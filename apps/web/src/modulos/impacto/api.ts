import {
  impactoDaInstituicao,
  impactoDaPlataforma,
  impactoDoDoador,
  type ImpactoDaInstituicao,
  type ImpactoDaPlataforma,
  type ImpactoDoDoador,
} from '@elos/contratos'

import { buscar } from '@/compartilhado/api'

export function buscarImpactoDaPlataforma(signal?: AbortSignal): Promise<ImpactoDaPlataforma> {
  return buscar('/impacto', impactoDaPlataforma, { signal })
}

export function buscarImpactoDoDoador(signal?: AbortSignal): Promise<ImpactoDoDoador> {
  return buscar('/impacto/doador', impactoDoDoador, { signal })
}

export function buscarImpactoDaInstituicao(signal?: AbortSignal): Promise<ImpactoDaInstituicao> {
  return buscar('/impacto/instituicao', impactoDaInstituicao, { signal })
}
