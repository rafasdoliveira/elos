import type { SituacaoDoPedidoDeEntrega } from '@elos/contratos'

export const FINAIS: SituacaoDoPedidoDeEntrega[] = ['entregue', 'sem-entregador', 'cancelado']

export function podeAvancar(situacao: SituacaoDoPedidoDeEntrega): boolean {
  return !FINAIS.includes(situacao)
}
