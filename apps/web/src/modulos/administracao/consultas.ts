import type {
  FiltroDeConexoesDaAuditoria,
  FiltroDeNecessidadesDaAuditoria,
  FiltroDeOfertasDaAuditoria,
} from '@elos/contratos'
import { useQuery } from '@tanstack/react-query'

import { buscarConexao, buscarConexoes, buscarNecessidades, buscarOfertas } from './api'

export function useOfertasDaAuditoria(filtros: FiltroDeOfertasDaAuditoria, habilitado: boolean) {
  return useQuery({
    queryKey: ['administracao', 'ofertas', filtros],
    queryFn: ({ signal }) => buscarOfertas(filtros, signal),
    enabled: habilitado,
  })
}

export function useNecessidadesDaAuditoria(
  filtros: FiltroDeNecessidadesDaAuditoria,
  habilitado: boolean,
) {
  return useQuery({
    queryKey: ['administracao', 'necessidades', filtros],
    queryFn: ({ signal }) => buscarNecessidades(filtros, signal),
    enabled: habilitado,
  })
}

export function useConexoesDaAuditoria(filtros: FiltroDeConexoesDaAuditoria, habilitado: boolean) {
  return useQuery({
    queryKey: ['administracao', 'conexoes', filtros],
    queryFn: ({ signal }) => buscarConexoes(filtros, signal),
    enabled: habilitado,
  })
}

export function useConexaoDaAuditoria(id: string) {
  return useQuery({
    queryKey: ['administracao', 'conexao', id],
    queryFn: ({ signal }) => buscarConexao(id, signal),
  })
}
