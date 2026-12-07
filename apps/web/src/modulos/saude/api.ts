import { respostaDaSaude, type RespostaDaSaude } from '@elos/contratos'

import { buscar } from '@/compartilhado/api'

export function buscarSaude(): Promise<RespostaDaSaude> {
  return buscar('/saude', respostaDaSaude)
}
