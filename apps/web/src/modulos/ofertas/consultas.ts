import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { EntregaDoDoador } from '@elos/contratos'

import {
  buscarChegadas,
  buscarEntregaDaOferta,
  buscarOfertas,
  cancelarOferta,
  confirmarRetirada,
  publicarOferta,
} from './api'

export const chavesDasOfertas = {
  minhas: ['ofertas'] as const,
  chegadas: ['ofertas', 'chegadas'] as const,
  entrega: (id: string) => ['ofertas', id, 'entrega'] as const,
}

const INTERVALO_DA_ENTREGA_MS = 30_000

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

// Só no sucesso: com o código errado, o diálogo continua aberto e a lista não mudou
export function useConfirmarRetirada() {
  const invalidar = useInvalidarOfertas()
  return useMutation({ mutationFn: confirmarRetirada, onSuccess: invalidar })
}

export function useChegadas() {
  return useQuery({
    queryKey: chavesDasOfertas.chegadas,
    queryFn: ({ signal }) => buscarChegadas(signal),
  })
}

// Entregue, trocada pela retirada ou devolvida, a entrega não muda mais (SPEC-028, CA-10)
function terminou(entrega: EntregaDoDoador | undefined): boolean {
  return entrega?.situacao === 'entregue' || entrega?.fim !== undefined
}

export function useEntregaDaOferta(id: string) {
  return useQuery({
    queryKey: chavesDasOfertas.entrega(id),
    queryFn: ({ signal }) => buscarEntregaDaOferta(id, signal),
    refetchInterval: ({ state: { data } }) =>
      data && !terminou(data) ? INTERVALO_DA_ENTREGA_MS : false,
  })
}
