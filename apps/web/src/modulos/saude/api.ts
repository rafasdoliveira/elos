import { respostaDaSaude, type RespostaDaSaude } from '@elos/contratos'

import { buscar } from '@/compartilhado/api'

export function buscarSaude(signal?: AbortSignal): Promise<RespostaDaSaude> {
  return buscar('/saude', respostaDaSaude, { signal })
}
