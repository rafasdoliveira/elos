import { SITUACOES_FINAIS_DO_PEDIDO, type SituacaoDoPedidoDeEntrega } from '@elos/contratos'

export function podeAvancar(situacao: SituacaoDoPedidoDeEntrega): boolean {
  return !SITUACOES_FINAIS_DO_PEDIDO.includes(situacao)
}
