import { respostaDaSaude, type RespostaDaSaude } from '@prato-cheio/contratos'

import { buscar } from '@/compartilhado/api'

export function buscarSaude(): Promise<RespostaDaSaude> {
  return buscar('/saude', respostaDaSaude)
}
