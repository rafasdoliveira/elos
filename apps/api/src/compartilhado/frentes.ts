import type { FrenteDeAtuacao } from '@elos/contratos'

// O enum do banco não aceita hífen: `assistencia-social` do contrato é `assistencia_social` no
// banco. Usado pelo cadastro da instituição (SPEC-004) e pela fila do admin (SPEC-005)
export const FRENTE_NO_BANCO = {
  alimentacao: 'alimentacao',
  saude: 'saude',
  'assistencia-social': 'assistencia_social',
} as const satisfies Record<FrenteDeAtuacao, string>

export type FrenteNoBanco = (typeof FRENTE_NO_BANCO)[FrenteDeAtuacao]

export const FRENTE_DO_CONTRATO = {
  alimentacao: 'alimentacao',
  saude: 'saude',
  assistencia_social: 'assistencia-social',
} as const satisfies Record<FrenteNoBanco, FrenteDeAtuacao>
