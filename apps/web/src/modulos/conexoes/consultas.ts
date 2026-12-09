import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { aceitarProposta, buscarProposta, buscarPropostas, recusarProposta } from './api'

export const chavesDasPropostas = {
  todas: ['propostas'] as const,
  lista: ['propostas', 'lista'] as const,
  uma: (id: string) => ['propostas', 'uma', id] as const,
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
  })
}

export function useAceitarProposta() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: aceitarProposta, onSettled: invalidar })
}

export function useRecusarProposta() {
  const invalidar = useInvalidarPropostas()
  return useMutation({ mutationFn: recusarProposta, onSettled: invalidar })
}
