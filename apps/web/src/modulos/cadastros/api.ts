import {
  detalheDoCadastro,
  filaDeCadastros,
  type CadastroNaFila,
  type DetalheDoCadastro,
  type RecusaDeCadastro,
} from '@elos/contratos'

import { buscar, enviarSemResposta } from '@/compartilhado/api'

// Rotas do admin da SPEC-003

export function buscarFila(signal?: AbortSignal): Promise<CadastroNaFila[]> {
  return buscar('/cadastros/pendentes', filaDeCadastros, { signal })
}

export function buscarCadastro(id: string, signal?: AbortSignal): Promise<DetalheDoCadastro> {
  return buscar(`/cadastros/${encodeURIComponent(id)}`, detalheDoCadastro, { signal })
}

export function aprovarCadastro(id: string): Promise<void> {
  return enviarSemResposta(`/cadastros/${encodeURIComponent(id)}/aprovacao`, undefined)
}

export function recusarCadastro(id: string, recusa: RecusaDeCadastro): Promise<void> {
  return enviarSemResposta(`/cadastros/${encodeURIComponent(id)}/recusa`, recusa)
}
