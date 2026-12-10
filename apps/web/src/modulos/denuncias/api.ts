import {
  denuncias,
  detalheDaDenuncia,
  type DenunciaNaLista,
  type DetalheDaDenuncia,
  type EncerramentoDaDenuncia,
  type SituacaoDaDenuncia,
} from '@elos/contratos'

import { buscar, enviarSemResposta } from '@/compartilhado/api'

// Rotas da SPEC-022, só do admin

export function buscarDenuncias(
  situacao: SituacaoDaDenuncia,
  signal?: AbortSignal,
): Promise<DenunciaNaLista[]> {
  return buscar(`/denuncias?situacao=${situacao}`, denuncias, { signal })
}

export function buscarDenuncia(id: string, signal?: AbortSignal): Promise<DetalheDaDenuncia> {
  return buscar(`/denuncias/${encodeURIComponent(id)}`, detalheDaDenuncia, { signal })
}

export function encerrarDenuncia({
  id,
  encerramento,
}: {
  id: string
  encerramento: EncerramentoDaDenuncia
}): Promise<void> {
  return enviarSemResposta(`/denuncias/${encodeURIComponent(id)}/encerramento`, encerramento)
}
