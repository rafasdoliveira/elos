import type { EncerramentoDaDenuncia, SituacaoDaDenuncia } from '@elos/contratos'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { buscarDenuncia, buscarDenuncias, encerrarDenuncia } from './api'

export function useDenuncias(situacao: SituacaoDaDenuncia) {
  return useQuery({
    queryKey: ['denuncias', 'lista', situacao],
    queryFn: ({ signal }) => buscarDenuncias(situacao, signal),
  })
}

export function useDenuncia(id: string) {
  return useQuery({
    queryKey: ['denuncias', 'detalhe', id],
    queryFn: ({ signal }) => buscarDenuncia(id, signal),
  })
}

// Mesmo na recusa (outro admin encerrou antes, CA-13), o detalhe e as listas são buscados de novo
export function useEncerrarDenuncia(id: string) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (encerramento: EncerramentoDaDenuncia) => encerrarDenuncia({ id, encerramento }),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['denuncias'] }),
  })
}
