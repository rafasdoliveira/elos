import {
  cotacaoDaProposta,
  propostaDaInstituicao,
  type ConfirmacaoDoValor,
  type CotacaoDaProposta,
  type PedidoDeEntregaDaProposta,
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

// Entrega ou retirada, depois do aceite (SPEC-019)
export function buscarCotacao(id: string, signal?: AbortSignal): Promise<CotacaoDaProposta> {
  return buscar(`/propostas/${encodeURIComponent(id)}/cotacao`, cotacaoDaProposta, { signal })
}

export function pedirEntrega({
  id,
  ...pedido
}: PedidoDeEntregaDaProposta & { id: string }): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/entrega`, pedido)
}

export function escolherRetirada(id: string): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/retirada/escolha`, undefined)
}

// A entrega que falhou vira retirada (SPEC-025)
export function trocarPorRetirada(id: string): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/entrega/retirada`, undefined)
}

// A decisão sobre a entrega mais cara (SPEC-026)
export function confirmarValor({
  id,
  ...valor
}: ConfirmacaoDoValor & { id: string }): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/entrega/valor`, valor)
}

export function desistirDaDoacao(id: string): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/desistencia`, undefined)
}

export function recusarProposta(id: string): Promise<void> {
  return enviarSemResposta(`/propostas/${encodeURIComponent(id)}/recusa`, undefined)
}
