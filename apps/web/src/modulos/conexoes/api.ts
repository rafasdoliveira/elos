import {
  propostaDaInstituicao,
  propostasDaInstituicao,
  type PropostaDaInstituicao,
  type PropostaNaLista,
} from '@elos/contratos'

import { buscar, enviarSemResposta } from '@/compartilhado/api'

// Rotas da instituição da SPEC-011

export function buscarPropostas(signal?: AbortSignal): Promise<PropostaNaLista[]> {
  return buscar('/propostas', propostasDaInstituicao, { signal })
}

export function buscarProposta(id: string, signal?: AbortSignal): Promise<PropostaDaInstituicao> {
  return buscar(`/propostas/${encodeURIComponent(id)}`, propostaDaInstituicao, { signal })
}

export function aceitarProposta({ id, atendido }: { id: string; atendido: number }): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/aceite`, { atendido })
}

export function recusarProposta(id: string): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/recusa`, undefined)
}
