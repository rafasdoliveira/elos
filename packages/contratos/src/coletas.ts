import { z } from 'zod'

import { formaDeChegada, motivoDaDevolucao } from './conexoes.js'
import { situacaoDoPedidoDeEntrega, type SituacaoDoPedidoDeEntrega } from './simulador-entregas.js'

// O doador acompanha a coleta (SPEC-028). Nada da instituição: nem nome, CNPJ, endereço, telefone,
// id dela ou da necessidade, nem o valor da entrega, que é dela (ADR-008, ADR-018, CA-22)

export const MENSAGEM_DE_ENTREGA_NAO_ENCONTRADA = 'Entrega não encontrada.'

// Os mesmos rótulos que a instituição vê (SPEC-025)
export const ROTULOS_DA_SITUACAO_DA_ENTREGA: Record<SituacaoDoPedidoDeEntrega, string> = {
  recebido: 'Pedido recebido',
  'entregador-designado': 'Entregador a caminho da coleta',
  coletado: 'Doação coletada',
  'a-caminho-da-entrega': 'A caminho da instituição',
  entregue: 'Entregue',
  'sem-entregador': 'Sem entregador disponível',
  cancelado: 'Entrega cancelada',
}

// Por que o entregador não vem mais: na tela (CA-12, CA-14 e CA-15) e no e-mail (CA-16)
export const FRASES_DA_COLETA_QUE_NAO_VEM = {
  cancelado:
    'O entregador cancelou a coleta. Estamos chamando outro entregador, com um código novo.',
  retirada:
    'A entrega foi trocada pela retirada: o entregador não vem mais. Quem buscar a doação vai informar o código de retirada.',
  devolvida:
    'Esta entrega não vai mais acontecer: o entregador não vem. A doação volta a ficar disponível para outra instituição.',
  validade: 'Esta entrega não vai mais acontecer: a validade da doação terminou.',
} as const

export const ASSUNTO_DA_COLETA_QUE_NAO_VEM = 'O entregador não vem mais buscar a sua doação'

// Trocada pela retirada, ou devolvida por um dos motivos da SPEC-026
export const fimDaEntrega = z.enum(['retirada', ...motivoDaDevolucao.options])

const historicoDaEntrega = z.array(
  z.strictObject({ situacao: situacaoDoPedidoDeEntrega, em: z.iso.datetime() }),
)

// Uma linha por oferta, pela proposta aceita mais recente com a forma escolhida (CA-4)
export const chegadaDoDoador = z.strictObject({
  oferta: z.uuid(),
  produto: z.string(),
  forma: formaDeChegada,
  // Na entrega: o código e a situação do pedido atual
  codigo: z.string().optional(),
  situacao: situacaoDoPedidoDeEntrega.optional(),
  // A proposta devolvida (CA-15)
  naoVaiAcontecer: z.literal(true).optional(),
  // Na retirada: quando foi confirmada (SPEC-012)
  retiradaEm: z.iso.datetime().optional(),
})

export const chegadasDoDoador = z.array(chegadaDoDoador)

// A entrega da oferta, tela 3.5 (CA-7 a CA-15)
export const entregaDoDoador = z.strictObject({
  oferta: z.uuid(),
  produto: z.string(),
  // Sem código na devolvida (CA-15)
  codigo: z.string().optional(),
  situacao: situacaoDoPedidoDeEntrega,
  // Só em entregador-designado, e só com a previsão gravada (CA-7, CA-8 e CA-21)
  coletaPrevistaEm: z.iso.datetime().optional(),
  // Só em sem-entregador, com a nova tentativa marcada (CA-13)
  proximaTentativaEm: z.iso.datetime().optional(),
  entregueEm: z.iso.datetime().optional(),
  historico: historicoDaEntrega,
  fim: fimDaEntrega.optional(),
})

export type FimDaEntrega = z.infer<typeof fimDaEntrega>
export type ChegadaDoDoador = z.infer<typeof chegadaDoDoador>
export type EntregaDoDoador = z.infer<typeof entregaDoDoador>
