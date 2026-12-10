import { TAMANHO_DA_PAGINA_DE_PEDIDOS, type DetalheDoPedidoDoOperador } from '@elos/contratos'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ErroDaApi } from '@/compartilhado/api'

import { controlar, type Controle, lerPedido, listarPedidos, reenviarAviso } from './api'

const CHAVE_DOS_PEDIDOS = ['pedidos']

function chaveDoPedido(id: string) {
  return ['pedido', id]
}

export function usePedidos() {
  return useInfiniteQuery({
    queryKey: CHAVE_DOS_PEDIDOS,
    queryFn: ({ pageParam, signal }) => listarPedidos(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (ultima, paginas) =>
      ultima.temMais ? paginas.length * TAMANHO_DA_PAGINA_DE_PEDIDOS : undefined,
  })
}

export function usePedido(id: string) {
  return useQuery({
    queryKey: chaveDoPedido(id),
    queryFn: ({ signal }) => lerPedido(id, signal),
  })
}

// O detalhe que volta já é o novo; a lista é lida de novo. No 409, o pedido mudou por outro
// caminho (o relógio): a tela relê para mostrar a situação atual (CA-20)
function useAtualizacaoDoPedido(id: string) {
  const clienteDeConsultas = useQueryClient()
  return {
    onSuccess: (detalhe: DetalheDoPedidoDoOperador) => {
      clienteDeConsultas.setQueryData(chaveDoPedido(id), detalhe)
      void clienteDeConsultas.invalidateQueries({ queryKey: CHAVE_DOS_PEDIDOS })
    },
    onError: (erro: unknown) => {
      if (erro instanceof ErroDaApi && erro.status === 409) {
        void clienteDeConsultas.invalidateQueries({ queryKey: chaveDoPedido(id) })
      }
    },
  }
}

export function useControle(id: string) {
  const atualizacao = useAtualizacaoDoPedido(id)
  return useMutation({
    mutationFn: (controle: Controle) => controlar(id, controle),
    ...atualizacao,
  })
}

export function useReenvio(id: string) {
  const atualizacao = useAtualizacaoDoPedido(id)
  return useMutation({ mutationFn: reenviarAviso, ...atualizacao })
}
