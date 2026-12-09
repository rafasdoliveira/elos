import type { SituacaoDaProposta } from '@elos/contratos'

export const ROTULOS_DAS_SITUACOES: Record<Exclude<SituacaoDaProposta, 'pendente'>, string> = {
  aceita: 'Aceita',
  recusada: 'Recusada',
  expirada: 'Prazo vencido',
}

export const AVISO_DO_ACEITE = 'Proposta aceita.'
export const AVISO_DA_RECUSA = 'Proposta recusada. A doação vai para outra instituição.'
