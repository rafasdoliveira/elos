import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { hojeEmFortaleza, type CategoriaDaNecessidade } from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import { EnvioDeEmail, type MensagemDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { inicioDoDia } from '../../compartilhado/formatos.js'
import { FRENTE_DO_CONTRATO } from '../../compartilhado/frentes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { contar } from '../../compartilhado/metricas/metricas.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { PontuacaoService } from '../pontuacao/pontuacao.service.js'
import { escolher, prazoParaResponder, type Historico } from './pontuacao.js'

const UM_DIA = 24 * 60 * 60 * 1000
const JANELA_DO_VOLUME = 30 * UM_DIA

// Os textos do e-mail; na tela, os rótulos são os do web (compartilhado/categorias.ts)
const ROTULOS_DAS_CATEGORIAS: Record<CategoriaDaNecessidade, string> = {
  alimentos: 'Alimentos',
  higiene: 'Produtos de higiene',
  limpeza: 'Materiais de limpeza',
  outros: 'Outros',
  medicamentos: 'Medicamentos',
}

const DATA_E_HORA_EM_FORTALEZA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Fortaleza',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

// dd/mm/aaaa HH:MM no horário de Fortaleza (CA-10)
export function dataEHora(instante: Date): string {
  const partes = Object.fromEntries(
    DATA_E_HORA_EM_FORTALEZA.formatToParts(instante).map((parte) => [parte.type, parte.value]),
  )
  return `${partes.day}/${partes.month}/${partes.year} ${partes.hour}:${partes.minute}`
}

// Outra rodada ou uma resposta mudou a oferta ou a necessidade no meio da gravação
class Corrida extends Error {}

interface DadosDoAviso {
  propostaId: string
  contaId: string
  email: string
  produto: string
  categoria: CategoriaDaNecessidade
  itens: number
  prazo: Date
}

@Injectable()
export class ConexoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
    private readonly email: EnvioDeEmail,
    private readonly config: ConfigService,
    private readonly pontuacao: PontuacaoService,
    // PinoLogger direto, como no CadastrosService: não depende da ordem de carga dos módulos
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConexoesService.name)
  }

  // A rodada da conexão: primeiro devolve as vencidas, para a oferta concorrer de novo na mesma
  // rodada (CA-13); depois os lembretes; por fim, propõe as ofertas disponíveis, as mais antigas antes
  async rodada(agora: Date): Promise<void> {
    await this.expirarPropostas(agora)
    await this.lembrar(agora)
    const ofertas = await this.prisma.oferta.findMany({
      where: {
        situacao: 'disponivel',
        validade: { gte: inicioDoDia(hojeEmFortaleza(agora)) },
      },
      orderBy: { criadaEm: 'asc' },
      select: { id: true },
    })
    for (const { id } of ofertas) await this.propor(id, agora)
  }

  // Devolve o id da proposta criada, ou null quando a oferta não tem necessidade compatível
  async propor(ofertaId: string, agora: Date): Promise<string | null> {
    const hoje = hojeEmFortaleza(agora)
    const oferta = await this.prisma.oferta.findFirst({
      where: { id: ofertaId, situacao: 'disponivel', validade: { gte: inicioDoDia(hoje) } },
      select: {
        produto: true,
        categoria: true,
        validade: true,
        doador: { select: { cep: true } },
        propostas: { select: { necessidade: { select: { instituicaoId: true } } } },
        _count: { select: { itens: true } },
      },
    })
    if (!oferta) return null

    const validade = oferta.validade.toISOString().slice(0, 10)
    // Quem já recebeu esta oferta e deixou vencer (ou recusou) não concorre de novo (CA-13)
    const jaReceberam = oferta.propostas.map((p) => p.necessidade.instituicaoId)
    const necessidades = await this.prisma.necessidade.findMany({
      where: {
        situacao: 'aberta',
        // A data-limite de hoje ainda vale; a vencida não concorre, mesmo antes de o
        // NecessidadesVencidas encerrá-la (SPEC-006, CA-8)
        OR: [{ dataLimite: null }, { dataLimite: { gte: inicioDoDia(hoje) } }],
        categoria: oferta.categoria,
        instituicaoId: { notIn: jaReceberam },
        instituicao: { conta: { situacao: 'aprovada' } },
      },
      select: {
        id: true,
        criadaEm: true,
        prioridade: true,
        instituicaoId: true,
        instituicao: {
          select: { cep: true, frente: true, contaId: true, conta: { select: { email: true } } },
        },
      },
    })
    const historicos = await this.historicos(
      [...new Set(necessidades.map((n) => n.instituicaoId))],
      agora,
    )
    const candidatas = necessidades.map((n) => ({
      contaId: n.instituicao.contaId,
      email: n.instituicao.conta.email,
      necessidadeId: n.id,
      instituicaoId: n.instituicaoId,
      criadaEm: n.criadaEm,
      prioridade: n.prioridade,
      cep: n.instituicao.cep,
      frente: FRENTE_DO_CONTRATO[n.instituicao.frente],
      historico: historicos.get(n.instituicaoId) ?? { diasSemDoacao: null, aceitasEm30Dias: 0 },
    }))
    // A configuração de agora vale para esta proposta; as já criadas ficam como estão (SPEC-021)
    const { versao: _versao, ...valores } = await this.pontuacao.atual()
    const escolha = escolher(
      { categoria: oferta.categoria, validade, cep: oferta.doador.cep },
      candidatas,
      hoje,
      valores,
    )
    if (!escolha) return null

    const { candidata, componentes } = escolha
    const prazo = new Date(agora.getTime() + prazoParaResponder(validade, hoje, valores))
    const proposta = await this.criar(ofertaId, candidata.necessidadeId, {
      ...componentes,
      pontuacao: escolha.pontuacao,
      pesos: { ...valores.pesos },
      diasSemDoacao: candidata.historico.diasSemDoacao,
      aceitasEm30Dias: candidata.historico.aceitasEm30Dias,
      prazo,
      criadaEm: agora,
    })
    if (!proposta) return null

    // Sem conta e sem ids: quem cria é a rodada, e os ids ligariam o doador à instituição (CA-17)
    contar('conexoes_criadas', { categoria: oferta.categoria })
    this.registro.registrarSemConta('proposta.criada')
    await this.avisar('email.proposta.falhou', {
      propostaId: proposta,
      contaId: candidata.contaId,
      email: candidata.email,
      produto: oferta.produto,
      categoria: oferta.categoria,
      itens: oferta._count.itens,
      prazo,
    })
    return proposta
  }

  // Prazo vencido ou oferta fora da validade: a proposta expira e cada lado volta ao que era
  // (CA-13, CA-15). Expirar não conta na equidade, que só olha as aceitas (CA-14)
  async expirarPropostas(agora: Date): Promise<void> {
    const hoje = inicioDoDia(hojeEmFortaleza(agora))
    const vencidas = await this.prisma.proposta.findMany({
      where: {
        situacao: 'pendente',
        OR: [{ prazo: { lte: agora } }, { oferta: { validade: { lt: hoje } } }],
      },
      select: {
        id: true,
        ofertaId: true,
        necessidadeId: true,
        oferta: { select: { validade: true } },
      },
    })
    for (const vencida of vencidas) {
      const passouDaValidade = vencida.oferta.validade < hoje
      const expirou = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.proposta.updateMany({
          where: { id: vencida.id, situacao: 'pendente' },
          data: { situacao: 'expirada', expiradaEm: agora },
        })
        if (count === 0) return false
        await tx.necessidade.updateMany({
          where: { id: vencida.necessidadeId, situacao: 'em_andamento' },
          data: { situacao: 'aberta' },
        })
        await tx.oferta.updateMany({
          where: { id: vencida.ofertaId, situacao: 'em_proposta' },
          data: passouDaValidade
            ? { situacao: 'expirada', expiradaEm: agora }
            : { situacao: 'disponivel' },
        })
        return true
      })
      if (!expirou) continue
      contar('propostas_respondidas', { situacao: 'expirada' })
      this.registro.registrarSemConta('proposta.expirada')
    }
  }

  // Um lembrete quando resta um quarto do prazo, uma vez só (ADR-026, CA-12)
  async lembrar(agora: Date): Promise<void> {
    const pendentes = await this.prisma.proposta.findMany({
      where: { situacao: 'pendente', lembreteEnviadoEm: null, prazo: { gt: agora } },
      select: {
        id: true,
        criadaEm: true,
        prazo: true,
        oferta: { select: { produto: true, categoria: true, _count: { select: { itens: true } } } },
        necessidade: {
          select: {
            instituicao: { select: { contaId: true, conta: { select: { email: true } } } },
          },
        },
      },
    })
    for (const proposta of pendentes) {
      const quartoDoPrazo = (proposta.prazo.getTime() - proposta.criadaEm.getTime()) / 4
      if (agora.getTime() < proposta.prazo.getTime() - quartoDoPrazo) continue
      // Condicional: uma resposta ou outra rodada ao mesmo tempo não recebe o lembrete de novo
      const { count } = await this.prisma.proposta.updateMany({
        where: { id: proposta.id, situacao: 'pendente', lembreteEnviadoEm: null },
        data: { lembreteEnviadoEm: agora },
      })
      if (count === 0) continue
      this.registro.registrarSemConta('proposta.lembrete')
      const { instituicao } = proposta.necessidade
      await this.avisar('email.lembrete.falhou', {
        propostaId: proposta.id,
        contaId: instituicao.contaId,
        email: instituicao.conta.email,
        produto: proposta.oferta.produto,
        categoria: proposta.oferta.categoria,
        itens: proposta.oferta._count.itens,
        prazo: proposta.prazo,
      })
    }
  }

  // A oferta e a necessidade mudam juntas com a proposta, cada uma só se ainda estiver livre (CA-9)
  private async criar(
    ofertaId: string,
    necessidadeId: string,
    dados: Omit<
      Parameters<PrismaService['proposta']['create']>[0]['data'],
      'oferta' | 'necessidade'
    >,
  ): Promise<string | null> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const oferta = await tx.oferta.updateMany({
          where: { id: ofertaId, situacao: 'disponivel' },
          data: { situacao: 'em_proposta' },
        })
        const necessidade = await tx.necessidade.updateMany({
          where: { id: necessidadeId, situacao: 'aberta' },
          data: { situacao: 'em_andamento' },
        })
        if (oferta.count === 0 || necessidade.count === 0) throw new Corrida()
        const { id } = await tx.proposta.create({
          data: { ...dados, ofertaId, necessidadeId },
          select: { id: true },
        })
        return id
      })
    } catch (erro) {
      if (erro instanceof Corrida) return null
      throw erro
    }
  }

  // Dias desde a última doação aceita e quantas foram aceitas nos últimos 30 dias (ADR-019)
  private async historicos(instituicoes: string[], agora: Date): Promise<Map<string, Historico>> {
    const historicos = new Map<string, Historico>()
    if (instituicoes.length === 0) return historicos
    const aceitas = await this.prisma.proposta.findMany({
      where: { situacao: 'aceita', necessidade: { instituicaoId: { in: instituicoes } } },
      select: { respondidaEm: true, necessidade: { select: { instituicaoId: true } } },
    })
    for (const { respondidaEm, necessidade } of aceitas) {
      if (!respondidaEm) continue
      const atual = historicos.get(necessidade.instituicaoId) ?? {
        diasSemDoacao: null,
        aceitasEm30Dias: 0,
      }
      const dias = Math.floor((agora.getTime() - respondidaEm.getTime()) / UM_DIA)
      historicos.set(necessidade.instituicaoId, {
        diasSemDoacao: atual.diasSemDoacao === null ? dias : Math.min(atual.diasSemDoacao, dias),
        aceitasEm30Dias:
          atual.aceitasEm30Dias +
          (agora.getTime() - respondidaEm.getTime() <= JANELA_DO_VOLUME ? 1 : 0),
      })
    }
    return historicos
  }

  // Sem nome, CNPJ, endereço, CEP nem distância do doador (ADR-008, ADR-026)
  private async avisar(acaoDaFalha: string, aviso: DadosDoAviso): Promise<void> {
    const lembrete = acaoDaFalha === 'email.lembrete.falhou'
    // || e não ??: WEB_URL vazio no ambiente também usa o padrão, como no CadastrosService
    const web = this.config.get<string>('WEB_URL') || 'http://localhost:5173'
    const texto = [
      lembrete
        ? 'Uma proposta de doação para a sua instituição ainda aguarda resposta.'
        : 'Sua instituição recebeu uma proposta de doação no Elos.',
      '',
      `Categoria: ${ROTULOS_DAS_CATEGORIAS[aviso.categoria]}`,
      `Produto: ${aviso.produto}`,
      `Itens: ${aviso.itens}`,
      '',
      `Responda até ${dataEHora(aviso.prazo)}.`,
      '',
      `Ver a proposta: ${web}/instituicao/propostas/${aviso.propostaId}`,
    ].join('\n')
    await this.enviar(aviso.contaId, acaoDaFalha, {
      para: aviso.email,
      assunto: lembrete
        ? 'Lembrete: proposta de doação aguardando resposta'
        : 'Nova proposta de doação no Elos',
      texto,
    })
  }

  // Falha no envio não desfaz a proposta nem muda o prazo (ADR-026, CA-11); o log leva só o id
  // opaco da conta (ADR-014)
  private async enviar(contaId: string, acaoDaFalha: string, mensagem: MensagemDeEmail) {
    try {
      await this.email.enviar(mensagem)
    } catch {
      this.logger.error({ acao: acaoDaFalha, contaId }, acaoDaFalha)
    }
  }
}
