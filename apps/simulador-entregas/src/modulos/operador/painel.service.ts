import { HttpStatus, Injectable } from '@nestjs/common'
import {
  MENSAGEM_DA_SITUACAO_QUE_MUDOU,
  MENSAGEM_DE_AVISO_NAO_ENCONTRADO,
  MENSAGEM_DE_AVISO_NAO_REENVIAVEL,
  MENSAGEM_DE_PEDIDO_NAO_ENCONTRADO,
  TAMANHO_DA_PAGINA_DE_PEDIDOS,
  avisoDoPedido,
  detalheDoPedidoDoOperador,
  pedidosDoOperador,
  type DetalheDoPedidoDoOperador,
  type PedidosDoOperador,
  type SituacaoDoPedidoDeEntrega,
} from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import { ErroDaApi } from '../../compartilhado/erros/erro-da-api.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { type Mudanca, PedidosService } from '../pedidos/pedidos.service.js'

const FINAIS: SituacaoDoPedidoDeEntrega[] = ['entregue', 'sem-entregador', 'cancelado']

const SEGUINTE: Partial<Record<SituacaoDoPedidoDeEntrega, SituacaoDoPedidoDeEntrega>> = {
  recebido: 'entregador-designado',
  'entregador-designado': 'coletado',
  coletado: 'a-caminho-da-entrega',
  'a-caminho-da-entrega': 'entregue',
}

const COM_TUDO = {
  cotacao: true,
  historico: { orderBy: { id: 'asc' } },
  eventos: { orderBy: { em: 'asc' }, include: { tentativas: { orderBy: { numero: 'asc' } } } },
} satisfies Prisma.PedidoInclude

type PedidoCompleto = Prisma.PedidoGetPayload<{ include: typeof COM_TUDO }>

type Controle = 'avancou' | 'sem-entregador' | 'cancelou'

function ponto(endereco: string | null, cep: string | null, contato: string | null) {
  return endereco && cep && contato ? { endereco, cep, contato } : null
}

function paraDetalhe(pedido: PedidoCompleto): DetalheDoPedidoDoOperador {
  const { cotacao } = pedido
  return detalheDoPedidoDoOperador.parse({
    id: pedido.id,
    situacao: pedido.situacao,
    ...(pedido.motivoDoCancelamento && { motivoDoCancelamento: pedido.motivoDoCancelamento }),
    veiculo: cotacao.veiculo,
    distanciaEmKm: cotacao.distanciaEmDecimos / 10,
    valorEmCentavos: cotacao.valorEmCentavos,
    itens: { volumes: pedido.volumes, pesoEmKg: pedido.pesoEmKg, volumeEmM3: pedido.volumeEmM3 },
    coleta: ponto(pedido.enderecoDeColeta, cotacao.cepDeColeta, pedido.contatoDeColeta),
    entrega: ponto(pedido.enderecoDeEntrega, cotacao.cepDeEntrega, pedido.contatoDeEntrega),
    historico: pedido.historico.map(({ situacao, em }) => ({ situacao, em: em.toISOString() })),
    avisos: pedido.eventos.map((evento) => ({
      id: evento.id,
      situacao: evento.situacao,
      em: evento.em.toISOString(),
      envio: evento.envio,
      proximaEm: evento.proximaEm?.toISOString() ?? null,
      tentativas: evento.tentativas.map(({ numero, em, status }) => ({
        numero,
        em: em.toISOString(),
        status,
      })),
    })),
  })
}

// O que o painel do operador vê e faz (SPEC-024). As mudanças passam pelo PedidosService, que grava
// o histórico e o aviso ao serviço de entregas na mesma transação (SPEC-023)
@Injectable()
export class PainelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pedidos: PedidosService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PainelService.name)
  }

  async listar(pular: number): Promise<PedidosDoOperador> {
    const [pagina, emAndamento, entregues, comFalha, avisosEsgotados] = await Promise.all([
      this.prisma.pedido.findMany({
        orderBy: [{ recebidoEm: 'desc' }, { id: 'asc' }],
        skip: pular,
        // Um a mais diz se há outra página
        take: TAMANHO_DA_PAGINA_DE_PEDIDOS + 1,
        include: { cotacao: { select: { veiculo: true, valorEmCentavos: true } } },
      }),
      this.prisma.pedido.count({ where: { situacao: { notIn: FINAIS } } }),
      this.prisma.pedido.count({ where: { situacao: 'entregue' } }),
      this.prisma.pedido.count({ where: { situacao: { in: ['sem-entregador', 'cancelado'] } } }),
      this.prisma.eventoDoWebhook.count({ where: { envio: 'esgotado' } }),
    ])
    return pedidosDoOperador.parse({
      metricas: { emAndamento, entregues, comFalha, avisosEsgotados },
      pedidos: pagina.slice(0, TAMANHO_DA_PAGINA_DE_PEDIDOS).map((pedido) => ({
        id: pedido.id,
        situacao: pedido.situacao,
        veiculo: pedido.cotacao.veiculo,
        valorEmCentavos: pedido.cotacao.valorEmCentavos,
        recebidoEm: pedido.recebidoEm.toISOString(),
        situacaoDesde: pedido.situacaoDesde.toISOString(),
      })),
      temMais: pagina.length > TAMANHO_DA_PAGINA_DE_PEDIDOS,
    })
  }

  async detalhe(id: string): Promise<DetalheDoPedidoDoOperador> {
    const pedido = await this.prisma.pedido.findUnique({ where: { id }, include: COM_TUDO })
    if (!pedido) throw new ErroDaApi(HttpStatus.NOT_FOUND, MENSAGEM_DE_PEDIDO_NAO_ENCONTRADO)
    return paraDetalhe(pedido)
  }

  async avancar(id: string, agora: Date): Promise<DetalheDoPedidoDoOperador> {
    const { situacao } = await this.situacaoAtual(id)
    const seguinte = SEGUINTE[situacao]
    return this.controlar(id, situacao, seguinte && { situacao: seguinte }, 'avancou', agora)
  }

  async semEntregador(id: string, agora: Date): Promise<DetalheDoPedidoDoOperador> {
    const { situacao } = await this.situacaoAtual(id)
    const mudanca: Mudanca | undefined =
      situacao === 'recebido' ? { situacao: 'sem-entregador' } : undefined
    return this.controlar(id, situacao, mudanca, 'sem-entregador', agora)
  }

  async cancelar(id: string, agora: Date): Promise<DetalheDoPedidoDoOperador> {
    const { situacao } = await this.situacaoAtual(id)
    const mudanca: Mudanca | undefined =
      situacao === 'entregador-designado'
        ? { situacao: 'cancelado', motivo: 'entregador' }
        : undefined
    return this.controlar(id, situacao, mudanca, 'cancelou', agora)
  }

  async reenviar(avisoId: string, agora: Date): Promise<DetalheDoPedidoDoOperador> {
    // O id vai a uma coluna uuid: outro formato nem chega ao banco
    if (!avisoDoPedido.shape.id.safeParse(avisoId).success) {
      throw new ErroDaApi(HttpStatus.NOT_FOUND, MENSAGEM_DE_AVISO_NAO_ENCONTRADO)
    }
    const { count } = await this.prisma.eventoDoWebhook.updateMany({
      where: { id: avisoId, envio: 'esgotado' },
      data: { envio: 'pendente', proximaEm: agora, tentativasDesde: agora },
    })
    const aviso = await this.prisma.eventoDoWebhook.findUnique({ where: { id: avisoId } })
    if (!aviso) throw new ErroDaApi(HttpStatus.NOT_FOUND, MENSAGEM_DE_AVISO_NAO_ENCONTRADO)
    if (count === 0) throw new ErroDaApi(HttpStatus.CONFLICT, MENSAGEM_DE_AVISO_NAO_REENVIAVEL)
    this.logger.info(
      { acao: 'operador.reenviou', pedidoId: aviso.pedidoId, situacao: aviso.situacao },
      'operador.reenviou',
    )
    return this.detalhe(aviso.pedidoId)
  }

  private async situacaoAtual(id: string): Promise<{ situacao: SituacaoDoPedidoDeEntrega }> {
    const pedido = await this.prisma.pedido.findUnique({
      where: { id },
      select: { situacao: true },
    })
    if (!pedido) throw new ErroDaApi(HttpStatus.NOT_FOUND, MENSAGEM_DE_PEDIDO_NAO_ENCONTRADO)
    return { situacao: pedido.situacao as SituacaoDoPedidoDeEntrega }
  }

  // A mudança só vale se o pedido ainda estiver na situação lida: o relógio pode tê-lo mudado
  private async controlar(
    id: string,
    de: SituacaoDoPedidoDeEntrega,
    mudanca: Mudanca | undefined,
    controle: Controle,
    agora: Date,
  ): Promise<DetalheDoPedidoDoOperador> {
    if (!mudanca || !(await this.pedidos.mudar(id, [de], mudanca, agora))) {
      throw new ErroDaApi(HttpStatus.CONFLICT, MENSAGEM_DA_SITUACAO_QUE_MUDOU)
    }
    const acao = `operador.${controle}`
    this.logger.info({ acao, pedidoId: id, situacao: mudanca.situacao }, acao)
    return this.detalhe(id)
  }
}
