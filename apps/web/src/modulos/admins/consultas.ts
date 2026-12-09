import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { aceitarConvite, buscarAdministradores, convidarAdmin, desativarAdmin } from './api'

export const chavesDosAdmins = { lista: ['admins'] as const }

// Mesmo na recusa (outro admin mudou a lista ao mesmo tempo), a lista é buscada de novo
function useInvalidarAdmins() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: chavesDosAdmins.lista })
}

export function useAdministradores() {
  return useQuery({
    queryKey: chavesDosAdmins.lista,
    queryFn: ({ signal }) => buscarAdministradores(signal),
  })
}

export function useConvidarAdmin() {
  const invalidar = useInvalidarAdmins()
  return useMutation({ mutationFn: convidarAdmin, onSettled: invalidar })
}

export function useDesativarAdmin() {
  const invalidar = useInvalidarAdmins()
  return useMutation({ mutationFn: desativarAdmin, onSettled: invalidar })
}

export function useAceitarConvite() {
  return useMutation({ mutationFn: aceitarConvite })
}
