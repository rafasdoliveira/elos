import {
  conexoesNaAuditoria,
  detalheDaAuditoria,
  necessidadesNaAuditoria,
  ofertasNaAuditoria,
  type ConexaoNaAuditoria,
  type DetalheDaAuditoria,
  type FiltroDeConexoes,
  type FiltroDeNecessidades,
  type FiltroDeOfertas,
  type NecessidadeNaAuditoria,
  type OfertaNaAuditoria,
} from '@elos/contratos'

import { buscar } from '@/compartilhado/api'

function consulta(parametros: Record<string, string | undefined>): string {
  const busca = new URLSearchParams()
  for (const [chave, valor] of Object.entries(parametros)) {
    if (valor) busca.set(chave, valor)
  }
  const texto = busca.toString()
  return texto ? `?${texto}` : ''
}

export function buscarOfertas(
  filtros: FiltroDeOfertas,
  signal?: AbortSignal,
): Promise<OfertaNaAuditoria[]> {
  return buscar(`/admin/ofertas${consulta(filtros)}`, ofertasNaAuditoria, { signal })
}

export function buscarNecessidades(
  filtros: FiltroDeNecessidades,
  signal?: AbortSignal,
): Promise<NecessidadeNaAuditoria[]> {
  return buscar(`/admin/necessidades${consulta(filtros)}`, necessidadesNaAuditoria, { signal })
}

export function buscarConexoes(
  filtros: FiltroDeConexoes,
  signal?: AbortSignal,
): Promise<ConexaoNaAuditoria[]> {
  return buscar(`/admin/conexoes${consulta(filtros)}`, conexoesNaAuditoria, { signal })
}

export function buscarConexao(id: string, signal?: AbortSignal): Promise<DetalheDaAuditoria> {
  return buscar(`/admin/conexoes/${encodeURIComponent(id)}`, detalheDaAuditoria, { signal })
}
