import { randomInt } from 'node:crypto'

import { HttpStatus, Injectable } from '@nestjs/common'
import {
  ALFABETO_DO_CODIGO,
  MENSAGEM_DE_CEP_FORA_DA_COTACAO,
  MENSAGEM_DE_COTACAO_NAO_ENCONTRADA,
  MENSAGEM_DE_COTACAO_VENCIDA,
  MENSAGEM_DE_PEDIDO_NAO_CANCELAVEL,
  MENSAGEM_DE_PEDIDO_NAO_ENCONTRADO,
  respostaDoPedidoDeEntrega,
  SITUACOES_FINAIS_DO_PEDIDO,
  type MotivoDoCancelamentoDaEntrega,
  type NovoPedidoDeEntrega,
  type RespostaDoPedidoDeEntrega,
  type SituacaoDoPedidoDeEntrega,
} from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import { ErroDaApi } from '../../compartilhado/erros/erro-da-api.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { Prisma } from '../../generated/prisma/client.js'
import { ConfiguracaoService } from '../configuracao/configuracao.service.js'

export interface Mudanca {
  situacao: SituacaoDoPedidoDeEntrega
  motivo?: MotivoDoCancelamentoDaEntrega
}

const CANCELAVEIS: SituacaoDoPedidoDeEntrega[] = ['recebido', 'entregador-designado']
const MINUTO = 60 * 1000
const TAMANHO_DO_CODIGO = 4
const TENTATIVAS_DE_CODIGO = 5

const COM_DETALHES = {
  cotacao: true,
  historico: { orderBy: { id: 'asc' } },
} satisfies Prisma.PedidoInclude

type PedidoComDetalhes = Prisma.PedidoGetPayload<{ include: typeof COM_DETALHES }>

function sortearId(): string {
  const codigo = Array.from(
    { length: TAMANHO_DO_CODIGO },
    () => ALFABETO_DO_CODIGO[randomInt(ALFABETO_DO_CODIGO.length)],
  )
  return `ENT-${codigo.join('')}`
}

function ehRepetido(erro: unknown): boolean {
  return erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002'
}

function paraResposta(pedido: PedidoComDetalhes): RespostaDoPedidoDeEntrega {
  return respostaDoPedidoDeEntrega.parse({
    id: pedido.id,
    referencia: pedido.referencia,
    veiculo: pedido.cotacao.veiculo,
    distanciaEmKm: pedido.cotacao.distanciaEmDecimos / 10,
    valorEmCentavos: pedido.cotacao.valorEmCentavos,
    situacao: pedido.situacao,
    ...(pedido.motivoDoCancelamento && { motivoDoCancelamento: pedido.motivoDoCancelamento }),
    // Só enquanto o entregador está a caminho da coleta (SPEC-028, CA-1)
    ...(pedido.situacao === 'entregador-designado' &&
      pedido.coletaPrevistaEm && { coletaPrevistaEm: pedido.coletaPrevistaEm.toISOString() }),
    historico: pedido.historico.map(({ situacao, em }) => ({ situacao, em: em.toISOString() })),
  })
}

@Injectable()
export class PedidosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuracao: ConfiguracaoService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PedidosService.name)
  }

  async criar(
    corpo: NovoPedidoDeEntrega,
    agora: Date,
  ): Promise<{ pedido: RespostaDoPedidoDeEntrega; novo: boolean }> {
    // Antes da cotação: a repetição devolve o mesmo pedido, mesmo com a cotação já vencida
    const existente = await this.porReferencia(corpo.referencia)
    if (existente) return { pedido: existente, novo: false }

    await this.conferirCotacao(corpo, agora)

    for (let tentativa = 1; ; tentativa++) {
      try {
        return { pedido: await this.gravar(corpo, agora), novo: true }
      } catch (erro) {
        if (!ehRepetido(erro)) throw erro
        // Ou a mesma referência chegou junto, ou o código sorteado já existia
        const simultaneo = await this.porReferencia(corpo.referencia)
        if (simultaneo) return { pedido: simultaneo, novo: false }
        if (tentativa === TENTATIVAS_DE_CODIGO) throw erro
      }
    }
  }

  async consultar(id: string): Promise<RespostaDoPedidoDeEntrega> {
    const pedido = await this.prisma.pedido.findUnique({ where: { id }, include: COM_DETALHES })
    if (!pedido) throw new ErroDaApi(HttpStatus.NOT_FOUND, MENSAGEM_DE_PEDIDO_NAO_ENCONTRADO)
    return paraResposta(pedido)
  }

  async cancelar(id: string, agora: Date): Promise<RespostaDoPedidoDeEntrega> {
    const mudanca: Mudanca = { situacao: 'cancelado', motivo: 'cliente' }
    if (!(await this.mudar(id, CANCELAVEIS, mudanca, agora))) {
      throw new ErroDaApi(HttpStatus.CONFLICT, MENSAGEM_DE_PEDIDO_NAO_CANCELAVEL)
    }
    return this.consultar(id)
  }

  // Só muda se o pedido ainda estiver em uma das situações de origem: o cancelamento e a rodada de
  // avanço podem chegar juntos. Devolve se mudou
  async mudar(id: string, de: string[], mudanca: Mudanca, agora: Date): Promise<boolean> {
    const { situacao, motivo } = mudanca
    const coletaPrevistaEm = await this.previsaoDaColeta(situacao, agora)
    const mudou = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.pedido.updateMany({
        where: { id, situacao: { in: de } },
        data: {
          situacao,
          situacaoDesde: agora,
          ...(situacao === 'coletado' && { coletadoEm: agora }),
          ...(SITUACOES_FINAIS_DO_PEDIDO.includes(situacao) && { finalizadoEm: agora }),
          ...(motivo && { motivoDoCancelamento: motivo }),
          coletaPrevistaEm,
        },
      })
      if (count === 0) return false
      await tx.mudancaDeSituacao.create({ data: { pedidoId: id, situacao, em: agora } })
      // Na mesma transação: a mudança gravada sempre tem o aviso ao serviço de entregas (SPEC-023)
      await tx.eventoDoWebhook.create({
        data: {
          pedidoId: id,
          situacao,
          em: agora,
          proximaEm: agora,
          ...(motivo && { motivoDoCancelamento: motivo }),
          coletaPrevistaEm,
        },
      })
      return true
    })
    if (mudou) {
      this.logger.info(
        { acao: 'pedido.situacao-mudou', pedidoId: id, situacao },
        'pedido.situacao-mudou',
      )
    }
    return mudou
  }

  // Com o tempo até a coleta da configuração daquele momento, também no modo manual e no avanço pelo
  // painel (SPEC-028, CA-1). Nas outras situações, a previsão deixa de valer
  private async previsaoDaColeta(situacao: SituacaoDoPedidoDeEntrega, agora: Date) {
    if (situacao !== 'entregador-designado') return null
    const { minutosAteColeta } = await this.configuracao.ler()
    return new Date(agora.getTime() + minutosAteColeta * MINUTO)
  }

  private async porReferencia(referencia: string): Promise<RespostaDoPedidoDeEntrega | null> {
    const pedido = await this.prisma.pedido.findUnique({
      where: { referencia },
      include: COM_DETALHES,
    })
    return pedido && paraResposta(pedido)
  }

  private async conferirCotacao(corpo: NovoPedidoDeEntrega, agora: Date): Promise<void> {
    const cotacao = await this.prisma.cotacao.findUnique({ where: { id: corpo.cotacao } })
    if (!cotacao) throw new ErroDaApi(HttpStatus.NOT_FOUND, MENSAGEM_DE_COTACAO_NAO_ENCONTRADA)
    if (cotacao.validaAte < agora) {
      throw new ErroDaApi(HttpStatus.CONFLICT, MENSAGEM_DE_COTACAO_VENCIDA)
    }
    if (cotacao.cepDeColeta !== corpo.coleta.cep || cotacao.cepDeEntrega !== corpo.entrega.cep) {
      throw new ErroDaApi(HttpStatus.UNPROCESSABLE_ENTITY, MENSAGEM_DE_CEP_FORA_DA_COTACAO)
    }
  }

  private async gravar(
    corpo: NovoPedidoDeEntrega,
    agora: Date,
  ): Promise<RespostaDoPedidoDeEntrega> {
    const pedido = await this.prisma.pedido.create({
      data: {
        id: sortearId(),
        referencia: corpo.referencia,
        cotacaoId: corpo.cotacao,
        enderecoDeColeta: corpo.coleta.endereco,
        contatoDeColeta: corpo.coleta.contato,
        enderecoDeEntrega: corpo.entrega.endereco,
        contatoDeEntrega: corpo.entrega.contato,
        ...corpo.itens,
        situacao: 'recebido',
        situacaoDesde: agora,
        recebidoEm: agora,
        historico: { create: { situacao: 'recebido', em: agora } },
      },
      include: COM_DETALHES,
    })
    return paraResposta(pedido)
  }
}
