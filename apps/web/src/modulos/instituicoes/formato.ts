import type { FrenteDeAtuacao } from '@elos/contratos'

// Na ordem em que aparecem no cadastro (SPEC-004, CA-11)
export const ROTULOS_DAS_FRENTES: Record<FrenteDeAtuacao, string> = {
  alimentacao: 'Alimentação',
  saude: 'Saúde',
  'assistencia-social': 'Assistência social',
}
