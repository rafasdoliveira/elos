import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  aceitarProposta,
  buscarCotacao,
  buscarProposta,
  buscarPropostas,
  escolherRetirada,
  pedirEntrega,
  recusarProposta,
  trocarPorRetirada,
} from './api'

const INTERVALO_DA_ENTREGA_MS = 30_000

export const chavesDasPropostas = {
  todas: ['propostas'] as const,
  lista: ['propostas', 'lista'] as const,
  uma: (id: string) => ['propostas', 'uma', id] as const,
  cotacao: (id: string) => ['propostas', 'cotacao', id] as const,
}

// Respondida ou recusada pela api (prazo vencido em outra aba), a lista e o detalhe mudaram
function useInvalidarPropostas() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: chavesDasPropostas.todas })
}

export function usePropostas() {
  return useQuery({
    queryKey: chavesDasPropostas.lista,
    queryFn: ({ signal }) => buscarPropostas(signal),
  })
}

// Contador do item "Propostas" da barra lateral (ADR-026); mesma consulta da lista, sem chamada a mais
export function usePropostasPendentes(): number {
  const propostas = usePropostas()
  return propostas.data?.filter((p) => p.situacao === 'pendente').length ?? 0
}

export function useProposta(id: string) {
  return useQuery({
    queryKey: chavesDasPropostas.uma(id),
    queryFn: ({ signal }) => buscarProposta(id, signal),
    // A entrega em andamento muda sozinha; entregue, não muda mais (SPEC-025, CA-2)
    refetchInterval: ({ state: { data } }) =>
      data?.entrega && !data.entregueEm ? INTERVALO_DA_ENTREGA_MS : false,
  })
}

export function useAceitarProposta() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: aceitarProposta, onSettled: invalidar })
}

// Sem nova tentativa sozinha: a tela mostra o erro e o botão "Tentar de novo" (SPEC-019, CA-4)
export function useCotacao(id: string, habilitada: boolean) {
  return useQuery({
    queryKey: chavesDasPropostas.cotacao(id),
    queryFn: ({ signal }) => buscarCotacao(id, signal),
    enabled: habilitada,
    retry: false,
  })
}

export function usePedirEntrega() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: pedirEntrega, onSettled: invalidar })
}

export function useEscolherRetirada() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: escolherRetirada, onSettled: invalidar })
}

export function useTrocarPorRetirada() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: trocarPorRetirada, onSettled: invalidar })
}

export function useRecusarProposta() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: recusarProposta, onSettled: invalidar })
}
