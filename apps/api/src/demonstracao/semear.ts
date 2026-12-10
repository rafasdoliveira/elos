import type { INestApplicationContext } from '@nestjs/common'
import { ALFABETO_DO_CODIGO, hojeEmFortaleza, modoDaEntrega } from '@elos/contratos'
import { argon2id, hash } from 'argon2'

import { randomInt } from 'node:crypto'

import { FRENTE_DO_CONTRATO } from '../compartilhado/frentes.js'
import { PrismaService } from '../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../compartilhado/sessao/guarda-de-sessao.js'
import { escolher, prazoParaResponder, type Historico } from '../modulos/conexoes/pontuacao.js'
import { PropostasService } from '../modulos/conexoes/propostas.service.js'
import { MensagensService } from '../modulos/mensagens/mensagens.service.js'
import { OfertasService } from '../modulos/ofertas/ofertas.service.js'
import { PontuacaoService } from '../modulos/pontuacao/pontuacao.service.js'
import {
  ADMIN,
  AGUARDANDO_A_ESCOLHA,
  CONCLUIDAS,
  CONVERSA,
  DISPONIVEIS,
  DOADORES,
  EM_RETIRADA,
  INSTITUICOES,
  PENDENTES,
  type DoacaoDaDemonstracao,
} from './dados.js'
import { DOMINIO_DA_DEMONSTRACAO, cnpjFicticio } from './protecao.js'

const UMA_HORA = 60 * 60 * 1000
const UM_DIA = 24 * UMA_HORA
const JANELA_DO_VOLUME = 30 * UM_DIA
const VALOR_DA_ENTREGA = { moto: 1308, carro: 3257 } as const

export interface ResumoDaDemonstracao {
  contas: number
  ofertas: number
  propostasPendentes: number
  concluidas: number
}

function email(nome: string): string {
  return `${nome}${DOMINIO_DA_DEMONSTRACAO}`
}

function dia(data: Date): string {
  return hojeEmFortaleza(data)
}

function codigoDaEntrega(): string {
  const alfabeto = ALFABETO_DO_CODIGO.replace(/[01ILO]/g, '')
  return `ENT-${Array.from({ length: 4 }, () => alfabeto[randomInt(alfabeto.length)]).join('')}`
}

// Apaga e recria tudo o que é da demonstração, pelos serviços da api: as propostas, os aceites, as
// retiradas e as entregas passam pelas mesmas regras do uso real (#213)
export async function semear(
  app: INestApplicationContext,
  senha: string,
  agora = new Date(),
): Promise<ResumoDaDemonstracao> {
  const prisma = app.get(PrismaService, { strict: false })
  const propostas = app.get(PropostasService, { strict: false })
  const ofertas = app.get(OfertasService, { strict: false })
  const mensagens = app.get(MensagensService, { strict: false })
  const pontuacao = app.get(PontuacaoService, { strict: false })

  // As contas levam doador, instituição, ofertas, necessidades e propostas junto (onDelete: Cascade)
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO_DA_DEMONSTRACAO } } })

  const senhaHash = await hash(senha, { type: argon2id })
  const inicio = new Date(agora.getTime() - 100 * UM_DIA)
  const contaBase = (perfil: 'admin' | 'empresa' | 'instituicao', aprovada: boolean) => ({
    senhaHash,
    perfil,
    situacao: aprovada ? ('aprovada' as const) : ('pendente' as const),
    emailConfirmadoEm: inicio,
    termosAceitosEm: inicio,
    versaoDosTermos: 'rascunho',
    criadaEm: inicio,
    ...(aprovada && { decididaEm: inicio }),
  })

  await prisma.conta.create({ data: { email: email(ADMIN.email), ...contaBase('admin', true) } })

  let numero = 0
  const doadores = new Map<string, { id: string; sessao: Sessao; telefone: string }>()
  for (const d of DOADORES) {
    numero += 1
    const conta = await prisma.conta.create({
      data: {
        email: email(d.email),
        ...contaBase('empresa', d.aprovado),
        doador: {
          create: {
            cnpj: cnpjFicticio(numero),
            razaoSocial: d.razaoSocial,
            responsavel: d.responsavel,
            endereco: d.endereco,
            cep: d.cep,
            consulta: 'feita',
            situacaoCadastral: 'ATIVA',
            codigoNaturezaJuridica: '2062',
            consultadoEm: inicio,
          },
        },
      },
      select: { id: true, doador: { select: { id: true } } },
    })
    doadores.set(d.chave, {
      id: conta.doador?.id ?? '',
      sessao: { contaId: conta.id, perfil: 'empresa' },
      telefone: d.telefone,
    })
  }

  const necessidades = new Map<string, { id: string; sessao: Sessao }>()
  for (const i of INSTITUICOES) {
    numero += 1
    const conta = await prisma.conta.create({
      data: {
        email: email(i.email),
        ...contaBase('instituicao', i.aprovada),
        instituicao: {
          create: {
            cnpj: cnpjFicticio(numero),
            razaoSocial: i.razaoSocial,
            responsavel: i.responsavel,
            endereco: i.endereco,
            cep: i.cep,
            frente: i.frente,
            responsavelTecnico: i.responsavelTecnico ?? null,
            registroNoConselho: i.registroNoConselho ?? null,
            consulta: 'feita',
            situacaoCadastral: 'ATIVA',
            codigoNaturezaJuridica: '3999',
            consultadoEm: inicio,
          },
        },
      },
      select: { id: true, instituicao: { select: { id: true } } },
    })
    const sessao: Sessao = { contaId: conta.id, perfil: 'instituicao' }
    for (const n of i.necessidades) {
      const criada = await prisma.necessidade.create({
        data: {
          instituicaoId: conta.instituicao?.id ?? '',
          descricao: n.descricao,
          categoria: n.categoria,
          quantidade: n.quantidade,
          unidade: n.unidade,
          prioridade: n.prioridade,
          criadaEm: inicio,
          ...(n.dataLimiteEmDias && {
            dataLimite: new Date(
              `${dia(new Date(agora.getTime() + n.dataLimiteEmDias * UM_DIA))}T00:00:00Z`,
            ),
          }),
          ...(n.encerrada && {
            situacao: 'encerrada',
            encerradaEm: new Date(agora.getTime() - 15 * UM_DIA),
            motivoDoEncerramento: 'instituicao',
          }),
        },
        select: { id: true },
      })
      necessidades.set(n.chave, { id: criada.id, sessao })
    }
  }

  async function publicar(
    doacao: Omit<DoacaoDaDemonstracao, 'necessidade' | 'atendido'>,
    quando: Date,
    // A que já vai ganhar proposta nasce em_proposta: a rodada da api, que roda junto, não a pega
    situacao: 'disponivel' | 'em_proposta' = 'em_proposta',
  ): Promise<string> {
    const doador = doadores.get(doacao.doador)
    if (!doador) throw new Error(`Doador ${doacao.doador} não está nos dados`)
    const modo = modoDaEntrega(doacao.itens)
    const { id } = await prisma.oferta.create({
      data: {
        doadorId: doador.id,
        produto: doacao.produto,
        categoria: doacao.categoria,
        validade: new Date(`${dia(new Date(quando.getTime() + 7 * UM_DIA))}T00:00:00Z`),
        modo,
        telefoneParaColeta: modo === 'retirada' ? null : doador.telefone,
        situacao,
        criadaEm: quando,
        itens: { create: doacao.itens },
      },
      select: { id: true },
    })
    return id
  }

  // Como a rodada da conexão, mas só com a necessidade escolhida: a pontuação, os componentes e o
  // prazo são os de verdade, e nenhuma conta de fora da demonstração recebe a oferta
  async function propor(ofertaId: string, chave: string, quando: Date): Promise<string> {
    const alvo = necessidades.get(chave)
    if (!alvo) throw new Error(`Necessidade ${chave} não está nos dados`)
    const oferta = await prisma.oferta.findUniqueOrThrow({
      where: { id: ofertaId },
      select: { categoria: true, validade: true, doador: { select: { cep: true } } },
    })
    const necessidade = await prisma.necessidade.findUniqueOrThrow({
      where: { id: alvo.id },
      select: {
        criadaEm: true,
        prioridade: true,
        instituicaoId: true,
        instituicao: { select: { cep: true, frente: true } },
      },
    })
    const historico = await historicoDe(necessidade.instituicaoId, quando)
    const { versao: _versao, ...valores } = await pontuacao.atual()
    const hoje = dia(quando)
    const validade = oferta.validade.toISOString().slice(0, 10)
    const escolha = escolher(
      { categoria: oferta.categoria, validade, cep: oferta.doador.cep },
      [
        {
          necessidadeId: alvo.id,
          instituicaoId: necessidade.instituicaoId,
          criadaEm: necessidade.criadaEm,
          prioridade: necessidade.prioridade,
          cep: necessidade.instituicao.cep,
          frente: FRENTE_DO_CONTRATO[necessidade.instituicao.frente],
          historico,
        },
      ],
      hoje,
      valores,
    )
    if (!escolha) throw new Error(`A oferta não concorre à necessidade ${chave}`)
    return prisma.$transaction(async (tx) => {
      await tx.necessidade.update({ where: { id: alvo.id }, data: { situacao: 'em_andamento' } })
      const { id } = await tx.proposta.create({
        data: {
          ofertaId,
          necessidadeId: alvo.id,
          ...escolha.componentes,
          pontuacao: escolha.pontuacao,
          pesos: { ...valores.pesos },
          diasSemDoacao: historico.diasSemDoacao,
          aceitasEm30Dias: historico.aceitasEm30Dias,
          prazo: new Date(quando.getTime() + prazoParaResponder(validade, hoje, valores)),
          criadaEm: quando,
        },
        select: { id: true },
      })
      return id
    })
  }

  // A mesma conta da rodada (ADR-019): dias desde a última aceita e aceitas em 30 dias
  async function historicoDe(instituicaoId: string, quando: Date): Promise<Historico> {
    const aceitas = await prisma.proposta.findMany({
      where: { situacao: 'aceita', respondidaEm: { lte: quando }, necessidade: { instituicaoId } },
      select: { respondidaEm: true },
    })
    let diasSemDoacao: number | null = null
    let aceitasEm30Dias = 0
    for (const { respondidaEm } of aceitas) {
      if (!respondidaEm) continue
      const passado = quando.getTime() - respondidaEm.getTime()
      const dias = Math.floor(passado / UM_DIA)
      diasSemDoacao = diasSemDoacao === null ? dias : Math.min(diasSemDoacao, dias)
      if (passado <= JANELA_DO_VOLUME) aceitasEm30Dias += 1
    }
    return { diasSemDoacao, aceitasEm30Dias }
  }

  async function aceitar(doacao: DoacaoDaDemonstracao, quando: Date) {
    const ofertaId = await publicar(doacao, new Date(quando.getTime() - UMA_HORA))
    const propostaId = await propor(ofertaId, doacao.necessidade, quando)
    const sessao = necessidades.get(doacao.necessidade)?.sessao as Sessao
    await propostas.aceitar(
      propostaId,
      doacao.atendido,
      sessao,
      new Date(quando.getTime() + UMA_HORA),
    )
    return { ofertaId, propostaId, sessao }
  }

  // Doações concluídas nos últimos meses: os números de impacto (SPEC-014 a SPEC-016)
  for (const doacao of CONCLUIDAS) {
    const quando = new Date(agora.getTime() - doacao.diasAtras * UM_DIA)
    const { ofertaId, propostaId, sessao } = await aceitar(doacao, quando)
    const chegou = new Date(quando.getTime() + 6 * UMA_HORA)
    const oferta = await prisma.oferta.findUniqueOrThrow({
      where: { id: ofertaId },
      select: { modo: true },
    })
    if (doacao.chegada === 'entrega' && oferta.modo !== 'retirada') {
      // O pedido ao provedor fica de fora: só o código e o valor, como o serviço de entregas grava,
      // e o aviso de entregue pelo mesmo caminho do serviço (SPEC-019, CA-14)
      const codigo = codigoDaEntrega()
      await prisma.proposta.update({
        where: { id: propostaId },
        data: {
          chegada: 'entrega',
          codigoDaEntrega: codigo,
          valorDaEntregaEmCentavos: VALOR_DA_ENTREGA[oferta.modo],
          situacaoDaEntrega: 'recebido',
        },
      })
      await propostas.registrarEvento({
        referencia: propostaId,
        codigo,
        situacao: 'entregue',
        em: chegou.toISOString(),
      })
      continue
    }
    if (oferta.modo !== 'retirada') await propostas.escolherRetirada(propostaId, sessao)
    const { codigoDeRetirada } = await prisma.proposta.findUniqueOrThrow({
      where: { id: propostaId },
      select: { codigoDeRetirada: true },
    })
    const doador = doadores.get(doacao.doador)?.sessao as Sessao
    await ofertas.confirmarRetirada(ofertaId, codigoDeRetirada, doador, chegou)
  }

  // Estados para o roteiro: propostas para aceitar ao vivo, uma aguardando a escolha da entrega e
  // uma retirada com código e conversa
  const recentes = new Date(agora.getTime() - 2 * UMA_HORA)
  for (const doacao of PENDENTES) {
    const ofertaId = await publicar(doacao, recentes)
    await propor(ofertaId, doacao.necessidade, agora)
  }
  await aceitar(AGUARDANDO_A_ESCOLHA, recentes)
  const retirada = await aceitar(EM_RETIRADA, recentes)
  for (const { autor, texto } of CONVERSA) {
    const lado =
      autor === 'instituicao'
        ? ({ autor, propostaId: retirada.propostaId } as const)
        : ({ autor, ofertaId: retirada.ofertaId } as const)
    const sessao =
      autor === 'instituicao'
        ? retirada.sessao
        : (doadores.get(EM_RETIRADA.doador)?.sessao as Sessao)
    await mensagens.enviar(lado, texto, sessao)
  }
  for (const doacao of DISPONIVEIS) await publicar(doacao, agora, 'disponivel')

  return {
    contas: 1 + DOADORES.length + INSTITUICOES.length,
    ofertas: CONCLUIDAS.length + PENDENTES.length + 2 + DISPONIVEIS.length,
    propostasPendentes: PENDENTES.length,
    concluidas: CONCLUIDAS.length,
  }
}
