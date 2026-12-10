import {
  chegadasDoDoador,
  entregaDoDoador,
  ofertasDoDoador,
  type ChegadaDoDoador,
  type EntregaDoDoador,
  respostaDaOferta,
  type NovaOferta,
  type OfertaDoDoador,
  type RespostaDaOferta,
} from '@elos/contratos'

import { buscar, enviar, enviarSemResposta } from '@/compartilhado/api'

// Rotas do doador da SPEC-007, da SPEC-008 e da SPEC-028

export function publicarOferta(oferta: NovaOferta): Promise<RespostaDaOferta> {
  return enviar('/ofertas', oferta, respostaDaOferta)
}

export function buscarOfertas(signal?: AbortSignal): Promise<OfertaDoDoador[]> {
  return buscar('/ofertas', ofertasDoDoador, { signal })
}

export function cancelarOferta(id: string): Promise<void> {
  return enviarSemResposta(`/ofertas/${encodeURIComponent(id)}/cancelamento`, undefined)
}

export function confirmarRetirada({ id, codigo }: { id: string; codigo: string }): Promise<void> {
  return enviarSemResposta(`/ofertas/${encodeURIComponent(id)}/retirada`, { codigo })
}

export function buscarChegadas(signal?: AbortSignal): Promise<ChegadaDoDoador[]> {
  return buscar('/ofertas/chegadas', chegadasDoDoador, { signal })
}

export function buscarEntregaDaOferta(id: string, signal?: AbortSignal): Promise<EntregaDoDoador> {
  return buscar(`/ofertas/${encodeURIComponent(id)}/entrega`, entregaDoDoador, { signal })
}
