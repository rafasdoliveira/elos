import { useQuery } from '@tanstack/react-query'

import { buscarImpactoDaPlataforma, buscarImpactoDoDoador } from './api'

// Sem nova tentativa: na falha, o cartão some e a tela segue (SPEC-014, CA-5)
export function useImpactoDaPlataforma() {
  return useQuery({
    queryKey: ['impacto', 'plataforma'],
    queryFn: ({ signal }) => buscarImpactoDaPlataforma(signal),
    retry: false,
  })
}

export function useImpactoDoDoador() {
  return useQuery({
    queryKey: ['impacto', 'doador'],
    queryFn: ({ signal }) => buscarImpactoDoDoador(signal),
  })
}
