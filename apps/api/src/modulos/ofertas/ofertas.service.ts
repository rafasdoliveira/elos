import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { ThrottlerException } from '@nestjs/throttler'
import {
  MENSAGEM_DE_CATEGORIA_FECHADA,
  MENSAGEM_DE_ENTREGA_NAO_ENCONTRADA,
  MENSAGEM_DE_CODIGO_ERRADO,
  MENSAGEM_DO_CODIGO,
  corpoDaRetirada,
  MENSAGEM_DE_OFERTA_SEM_RETIRADA,
  MENSAGEM_DE_OFERTA_NAO_CANCELAVEL,
  MENSAGEM_DE_OFERTA_NAO_ENCONTRADA,
  MENSAGEM_DE_VALIDADE_CURTA,
  hojeEmFortaleza,
  modoDaEntrega,
  validadeAntesDeAmanha,
  type ChegadaDoDoador,
  type EntregaDoDoador,
  type FimDaEntrega,
  type NovaOferta,
  type SituacaoDaEntrega,
  type OfertaDoDoador,
  type RespostaDaOferta,
  type SituacaoDaOferta,
} from '@elos/contratos'

import { FORMATO_DE_UUID, inicioDoDia } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { contar } from '../../compartilhado/metricas/metricas.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import type { SituacaoDaOferta as SituacaoDaOfertaNoBanco } from '../../generated/prisma/client.js'

// O Prisma não aceita hífen no enum (SPEC-010)
const SITUACAO_DO_CONTRATO = {
  disponivel: 'disponivel',
  em_proposta: 'em-proposta',
  conectada: 'conectada',
  concluida: 'concluida',
  expirada: 'expirada',
  cancelada: 'cancelada',
} as const satisfies Record<SituacaoDaOfertaNoBanco, SituacaoDaOferta>

const UMA_HORA = 60 * 60 * 1000
const LIMITE_DE_ERROS = 5

// A proposta aceita com a forma de chegada escolhida, inclusive a devolvida (SPEC-028)
const COM_CHEGADA = {
  situacao: { in: ['aceita' as const, 'devolvida' as const] },
  chegada: { not: null },
}

// Sem aviso ainda, o pedido acabou de ser recebido (SPEC-019). Sem conferência: a coluna só recebe
// situações do contrato, vindas do aviso já validado do serviço de entregas
function situacaoAtual(situacao: string | null): SituacaoDaEntrega {
  return (situacao ?? 'recebido') as SituacaoDaEntrega
}

@Injectable()
export class OfertasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  async publicar(oferta: NovaOferta, sessao: Sessao): Promise<RespostaDaOferta> {
    if (oferta.categoria === 'medicamentos') {
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CATEGORIA_FECHADA))
    }
    // Conferida aqui, e não no schema, para a mensagem chegar à tela (CA-10)
    if (validadeAntesDeAmanha(oferta.validade, new Date())) {
      throw paraQuemUsa(new BadRequestException(MENSAGEM_DE_VALIDADE_CURTA))
    }
    const doador = await this.prisma.doador.findUnique({
      where: { contaId: sessao.contaId },
      select: { id: true },
    })
    if (!doador) throw new ForbiddenException()

    const modo = modoDaEntrega(oferta.itens)
    const criada = await this.prisma.oferta.create({
      data: {
        doadorId: doador.id,
        produto: oferta.produto,
        categoria: oferta.categoria,
        validade: inicioDoDia(oferta.validade),
        condicoes: oferta.condicoes || null,
        // Calculado aqui: o modo enviado pela tela não vale (CA-8)
        modo,
        itens: { create: oferta.itens },
        // Só para o entregador; não vai à resposta nem ao log (SPEC-019, CA-11 e CA-12)
        telefoneParaColeta: modo === 'retirada' ? null : (oferta.telefoneParaColeta ?? null),
      },
      select: { id: true, modo: true },
    })
    contar('ofertas_publicadas', { categoria: oferta.categoria })
    this.registro.registrar({
      acao: 'oferta.publicada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
    return criada
  }

  // Só as do doador da sessão (CA-4), sem as condições nem dados do doador (CA-5)
  async listar(sessao: Sessao): Promise<OfertaDoDoador[]> {
    const ofertas = await this.prisma.oferta.findMany({
      where: { doador: { contaId: sessao.contaId } },
      orderBy: { criadaEm: 'desc' },
      select: {
        id: true,
        produto: true,
        categoria: true,
        validade: true,
        modo: true,
        situacao: true,
        _count: { select: { itens: true } },
        // O código da entrega, para o doador conferir com o entregador (SPEC-019, CA-13)
        propostas: {
          where: { situacao: 'aceita', chegada: 'entrega' },
          select: { codigoDaEntrega: true },
        },
      },
    })
    return ofertas.map(({ _count, validade, situacao, propostas, ...oferta }) => {
      const codigoDaEntrega = propostas[0]?.codigoDaEntrega
      return {
        ...oferta,
        situacao: SITUACAO_DO_CONTRATO[situacao],
        validade: validade.toISOString().slice(0, 10),
        itens: _count.itens,
        ...(codigoDaEntrega && { codigoDaEntrega }),
      }
    })
  }

  // O doador digita o código que a instituição mostra; certo, a doação fica concluída para os dois
  // lados (SPEC-012, CA-6 a CA-15). O código não vai ao log nem à resposta
  async confirmarRetirada(
    id: string,
    codigoEnviado: unknown,
    sessao: Sessao,
    agora = new Date(),
  ): Promise<void> {
    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_OFERTA_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada
    const lido = corpoDaRetirada.safeParse({ codigo: codigoEnviado })
    if (!lido.success) throw paraQuemUsa(new BadRequestException(MENSAGEM_DO_CODIGO))
    const { codigo } = lido.data
    const oferta = await this.prisma.oferta.findFirst({
      where: { id, doador: { contaId: sessao.contaId } },
      select: {
        situacao: true,
        categoria: true,
        propostas: {
          // Na entrega não há código de retirada: o doador entrega ao entregador (SPEC-019, CA-13)
          where: { situacao: 'aceita', chegada: 'retirada', retiradaEm: null },
          select: {
            id: true,
            codigoDeRetirada: true,
            errosDeRetirada: true,
            errosDeRetiradaDesde: true,
          },
        },
      },
    })
    if (!oferta) throw naoEncontrada
    const [proposta] = oferta.propostas
    if (oferta.situacao !== 'conectada' || !proposta) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_OFERTA_SEM_RETIRADA))
    }

    // 5 erros na última hora bloqueiam a sexta tentativa, certa ou errada (CA-9)
    const janelaAberta =
      proposta.errosDeRetiradaDesde !== null &&
      agora.getTime() - proposta.errosDeRetiradaDesde.getTime() < UMA_HORA
    if (janelaAberta && proposta.errosDeRetirada >= LIMITE_DE_ERROS) throw new ThrottlerException()

    if (codigo !== proposta.codigoDeRetirada) {
      await this.prisma.proposta.update({
        where: { id: proposta.id },
        data: janelaAberta
          ? { errosDeRetirada: { increment: 1 } }
          : { errosDeRetirada: 1, errosDeRetiradaDesde: agora },
      })
      this.registro.registrar({
        acao: 'oferta.retirada-recusada',
        contaId: sessao.contaId,
        perfil: sessao.perfil,
      })
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CODIGO_ERRADO))
    }

    const concluida = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.oferta.updateMany({
        where: { id, situacao: 'conectada' },
        data: { situacao: 'concluida' },
      })
      if (count === 0) return false
      await tx.proposta.update({ where: { id: proposta.id }, data: { retiradaEm: agora } })
      return true
    })
    if (!concluida) throw paraQuemUsa(new ConflictException(MENSAGEM_DE_OFERTA_SEM_RETIRADA))
    contar('doacoes_concluidas', { categoria: oferta.categoria })
    this.registro.registrar({
      acao: 'oferta.retirada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  async cancelar(id: string, sessao: Sessao): Promise<void> {
    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_OFERTA_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada
    const daSessao = { id, doador: { contaId: sessao.contaId } }
    // Condicional: uma expiração ou um cancelamento ao mesmo tempo não é sobrescrito
    const { count } = await this.prisma.oferta.updateMany({
      where: { ...daSessao, situacao: 'disponivel' },
      data: { situacao: 'cancelada', canceladaEm: new Date() },
    })
    if (count === 0) {
      // A de outro doador responde igual à que não existe (CA-9)
      const existe = await this.prisma.oferta.findFirst({ where: daSessao, select: { id: true } })
      if (!existe) throw naoEncontrada
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_OFERTA_NAO_CANCELAVEL))
    }
    this.registro.registrar({
      acao: 'oferta.cancelada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  // Uma linha por oferta, pela proposta mais recente com a forma escolhida (SPEC-028, CA-4). Nada
  // da instituição nem o valor da entrega (ADR-008, CA-22)
  async chegadas(sessao: Sessao): Promise<ChegadaDoDoador[]> {
    const propostas = await this.prisma.proposta.findMany({
      where: { ...COM_CHEGADA, oferta: { doador: { contaId: sessao.contaId } } },
      orderBy: { criadaEm: 'desc' },
      select: {
        ofertaId: true,
        situacao: true,
        chegada: true,
        codigoDaEntrega: true,
        situacaoDaEntrega: true,
        retiradaEm: true,
        oferta: { select: { produto: true } },
      },
    })
    const vistas = new Set<string>()
    return propostas.flatMap((proposta): ChegadaDoDoador[] => {
      if (vistas.has(proposta.ofertaId)) return []
      vistas.add(proposta.ofertaId)
      const linha = { oferta: proposta.ofertaId, produto: proposta.oferta.produto }
      if (proposta.chegada === 'retirada') {
        return [
          {
            ...linha,
            forma: 'retirada' as const,
            ...(proposta.retiradaEm && { retiradaEm: proposta.retiradaEm.toISOString() }),
          },
        ]
      }
      const devolvida = proposta.situacao === 'devolvida'
      return [
        {
          ...linha,
          forma: 'entrega' as const,
          ...(!devolvida && proposta.codigoDaEntrega && { codigo: proposta.codigoDaEntrega }),
          situacao: situacaoAtual(proposta.situacaoDaEntrega),
          ...(devolvida && { naoVaiAcontecer: true as const }),
        },
      ]
    })
  }

  // A entrega da oferta, tela 3.5 (SPEC-028, CA-7 a CA-15). A de outro doador, ou a oferta sem
  // entrega, responde como a que não existe (CA-19)
  async entrega(id: string, sessao: Sessao): Promise<EntregaDoDoador> {
    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_ENTREGA_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada
    const proposta = await this.prisma.proposta.findFirst({
      where: { ...COM_CHEGADA, ofertaId: id, oferta: { doador: { contaId: sessao.contaId } } },
      orderBy: { criadaEm: 'desc' },
      select: {
        situacao: true,
        chegada: true,
        codigoDaEntrega: true,
        situacaoDaEntrega: true,
        coletaPrevistaEm: true,
        proximaTentativaEm: true,
        entregueEm: true,
        motivoDaDevolucao: true,
        oferta: { select: { produto: true } },
        situacoesDaEntrega: { orderBy: { em: 'asc' }, select: { situacao: true, em: true } },
      },
    })
    if (!proposta?.codigoDaEntrega) throw naoEncontrada

    const devolvida = proposta.situacao === 'devolvida'
    let fim: FimDaEntrega | undefined
    if (devolvida) fim = proposta.motivoDaDevolucao ?? 'prazo'
    else if (proposta.chegada === 'retirada') fim = 'retirada'
    const situacao = situacaoAtual(proposta.situacaoDaEntrega)
    const emAndamento = fim === undefined
    // A previsão vale só a caminho da coleta; a próxima tentativa, só sem entregador (CA-8, CA-13)
    const previsao =
      emAndamento && situacao === 'entregador-designado' ? proposta.coletaPrevistaEm : null
    const tentativa =
      emAndamento && situacao === 'sem-entregador' ? proposta.proximaTentativaEm : null
    return {
      oferta: id,
      produto: proposta.oferta.produto,
      ...(!devolvida && { codigo: proposta.codigoDaEntrega }),
      situacao,
      ...(previsao && { coletaPrevistaEm: previsao.toISOString() }),
      ...(tentativa && { proximaTentativaEm: tentativa.toISOString() }),
      ...(proposta.entregueEm && { entregueEm: proposta.entregueEm.toISOString() }),
      historico: proposta.situacoesDaEntrega.map(({ situacao: passo, em }) => ({
        situacao: situacaoAtual(passo),
        em: em.toISOString(),
      })),
      ...(fim && { fim }),
    }
  }

  // A validade de hoje ainda vale: expira a partir do dia seguinte em Fortaleza (SPEC-008, CA-11)
  async expirarVencidas(agora: Date): Promise<void> {
    const { count } = await this.prisma.oferta.updateMany({
      where: { situacao: 'disponivel', validade: { lt: inicioDoDia(hojeEmFortaleza(agora)) } },
      data: { situacao: 'expirada', expiradaEm: agora },
    })
    // Sem conta: quem expira é o relógio. Nem produto nem doador vão ao log (ADR-014)
    if (count > 0) this.registro.registrarSemConta('oferta.expirada')
  }
}
