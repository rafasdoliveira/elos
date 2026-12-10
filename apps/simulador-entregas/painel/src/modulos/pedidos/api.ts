import {
  detalheDoPedidoDoOperador,
  pedidosDoOperador,
  type DetalheDoPedidoDoOperador,
  type PedidosDoOperador,
} from '@elos/contratos'

import { buscar, enviar } from '@/compartilhado/api'

export type Controle = 'avanco' | 'sem-entregador' | 'cancelamento'

export function listarPedidos(pular: number, signal?: AbortSignal): Promise<PedidosDoOperador> {
  const caminho = pular > 0 ? `/pedidos?pular=${pular}` : '/pedidos'
  return buscar(caminho, pedidosDoOperador, { signal })
}

export function lerPedido(id: string, signal?: AbortSignal): Promise<DetalheDoPedidoDoOperador> {
  return buscar(`/pedidos/${encodeURIComponent(id)}`, detalheDoPedidoDoOperador, { signal })
}

export function controlar(id: string, controle: Controle): Promise<DetalheDoPedidoDoOperador> {
  return enviar(`/pedidos/${encodeURIComponent(id)}/${controle}`, {}, detalheDoPedidoDoOperador)
}

export function reenviarAviso(avisoId: string): Promise<DetalheDoPedidoDoOperador> {
  return enviar(`/avisos/${encodeURIComponent(avisoId)}/reenvio`, {}, detalheDoPedidoDoOperador)
}
