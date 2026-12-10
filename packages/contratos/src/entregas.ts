import { z } from 'zod'

import {
  novoPedidoDeEntrega,
  pedidoDeCotacao,
  respostaDaCotacao,
  situacaoDoPedidoDeEntrega,
  veiculoDaEntrega,
} from './simulador-entregas.js'

// Entre a api e o serviço de entregas (ADR-018, SPEC-019), pela rede interna e com o token de
// serviço do ambiente nas duas direções. O endereço e o telefone das partes só passam por aqui

export const MENSAGEM_DE_TOKEN_DE_SERVICO_INVALIDO = 'Token de serviço inválido.'
export const MENSAGEM_DO_PROVEDOR_FORA = 'O provedor de entregas não respondeu.'

// A cotação vai como está ao provedor
export const cotacaoDaEntrega = pedidoDeCotacao
export const respostaDaCotacaoDaEntrega = respostaDaCotacao

// A referência é o id da proposta: o mesmo pedido duas vezes devolve a mesma entrega
export const pedidoDaEntrega = novoPedidoDeEntrega.extend({ referencia: z.uuid() })

export const situacaoDaEntrega = situacaoDoPedidoDeEntrega

export const respostaDaEntrega = z.object({
  referencia: z.uuid(),
  codigo: z.string().regex(/^ENT-[A-Z2-9]{4}$/),
  veiculo: veiculoDaEntrega,
  valorEmCentavos: z.number().int().positive(),
  situacao: situacaoDaEntrega,
})

// O serviço avisa a api a cada mudança da situação, e tenta de novo até ela responder 2xx
export const eventoDaEntrega = z.strictObject({
  referencia: z.uuid(),
  codigo: z.string().regex(/^ENT-[A-Z2-9]{4}$/),
  situacao: situacaoDaEntrega,
  // Repassada do provedor, só em entregador-designado (SPEC-028)
  coletaPrevistaEm: z.iso.datetime().optional(),
  em: z.iso.datetime(),
})

export type CotacaoDaEntrega = z.input<typeof cotacaoDaEntrega>
export type RespostaDaCotacaoDaEntrega = z.infer<typeof respostaDaCotacaoDaEntrega>
export type PedidoDaEntrega = z.input<typeof pedidoDaEntrega>
export type SituacaoDaEntrega = z.infer<typeof situacaoDaEntrega>
export type RespostaDaEntrega = z.infer<typeof respostaDaEntrega>
export type EventoDaEntrega = z.infer<typeof eventoDaEntrega>
