import type { SituacaoDaNecessidade } from '@elos/contratos'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  buscarFrente,
  buscarNecessidade,
  buscarNecessidades,
  editarNecessidade,
  encerrarNecessidade,
  registrarNecessidade,
} from './api'

export const chavesDasNecessidades = {
  todas: ['necessidades'] as const,
  frente: ['necessidades', 'frente'] as const,
  daSituacao: (situacao: SituacaoDaNecessidade) => ['necessidades', 'lista', situacao] as const,
  uma: (id: string) => ['necessidades', 'uma', id] as const,
}

// As listas guardadas já não valem depois de registrar, editar ou encerrar
function useInvalidarNecessidades() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: chavesDasNecessidades.todas })
}

export function useFrente() {
  return useQuery({
    queryKey: chavesDasNecessidades.frente,
    queryFn: ({ signal }) => buscarFrente(signal),
  })
}

export function useNecessidades(situacao: SituacaoDaNecessidade) {
  return useQuery({
    queryKey: chavesDasNecessidades.daSituacao(situacao),
    queryFn: ({ signal }) => buscarNecessidades(situacao, signal),
  })
}

export function useNecessidade(id: string) {
  return useQuery({
    queryKey: chavesDasNecessidades.uma(id),
    queryFn: ({ signal }) => buscarNecessidade(id, signal),
  })
}

export function useRegistrarNecessidade() {
  const invalidar = useInvalidarNecessidades()
  return useMutation({ mutationFn: registrarNecessidade, onSuccess: invalidar })
}

export function useEditarNecessidade() {
  const invalidar = useInvalidarNecessidades()
  return useMutation({ mutationFn: editarNecessidade, onSuccess: invalidar })
}

// Mesmo na recusa (a necessidade mudou em outra aba), as listas são buscadas de novo
export function useEncerrarNecessidade() {
  const invalidar = useInvalidarNecessidades()
  return useMutation({ mutationFn: encerrarNecessidade, onSettled: invalidar })
}
