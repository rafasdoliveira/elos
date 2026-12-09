import {
  frenteDaInstituicao,
  necessidadeDaInstituicao,
  necessidadesDaInstituicao,
  type FrenteDaInstituicao,
  type NecessidadeDaInstituicao,
  type NovaNecessidade,
  type SituacaoDaNecessidade,
} from '@elos/contratos'

import { buscar, enviar, enviarSemResposta, substituir } from '@/compartilhado/api'

// Rotas da instituição da SPEC-006

export function buscarFrente(signal?: AbortSignal): Promise<FrenteDaInstituicao> {
  return buscar('/necessidades/frente', frenteDaInstituicao, { signal })
}

export function buscarNecessidades(
  situacao: SituacaoDaNecessidade,
  signal?: AbortSignal,
): Promise<NecessidadeDaInstituicao[]> {
  return buscar(`/necessidades?situacao=${situacao}`, necessidadesDaInstituicao, { signal })
}

export function buscarNecessidade(
  id: string,
  signal?: AbortSignal,
): Promise<NecessidadeDaInstituicao> {
  return buscar(`/necessidades/${encodeURIComponent(id)}`, necessidadeDaInstituicao, { signal })
}

export function registrarNecessidade(dados: NovaNecessidade): Promise<NecessidadeDaInstituicao> {
  return enviar('/necessidades', dados, necessidadeDaInstituicao)
}

export function editarNecessidade({
  id,
  dados,
}: {
  id: string
  dados: NovaNecessidade
}): Promise<NecessidadeDaInstituicao> {
  return substituir(`/necessidades/${encodeURIComponent(id)}`, dados, necessidadeDaInstituicao)
}

export function encerrarNecessidade(id: string): Promise<void> {
  return enviarSemResposta(`/necessidades/${encodeURIComponent(id)}/encerramento`, undefined)
}
