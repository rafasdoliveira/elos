import { useQuery } from '@tanstack/react-query'

import { buscarSaude } from './api'

export const chavesDaSaude = {
  situacao: ['saude', 'situacao'] as const,
}

export function useSaude() {
  return useQuery({
    queryKey: chavesDaSaude.situacao,
    queryFn: ({ signal }) => buscarSaude(signal),
  })
}
