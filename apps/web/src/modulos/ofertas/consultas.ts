import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { buscarOfertas, cancelarOferta, publicarOferta } from './api'

export const chavesDasOfertas = { minhas: ['ofertas'] as const }

// A lista guardada já não vale depois de publicar ou cancelar
function useInvalidarOfertas() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: chavesDasOfertas.minhas })
}

export function usePublicarOferta() {
  const invalidar = useInvalidarOfertas()
  return useMutation({ mutationFn: publicarOferta, onSuccess: invalidar })
}

export function useOfertas() {
  return useQuery({
    queryKey: chavesDasOfertas.minhas,
    queryFn: ({ signal }) => buscarOfertas(signal),
  })
}

// Mesmo na recusa (a oferta expirou ou foi cancelada em outra aba), a lista é buscada de novo
export function useCancelarOferta() {
  const invalidar = useInvalidarOfertas()
  return useMutation({ mutationFn: cancelarOferta, onSettled: invalidar })
}
