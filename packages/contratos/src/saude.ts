import { z } from 'zod'

// Resposta do GET /saude da api. O banco aparece à parte: a api pode estar no ar com o banco fora.
export const situacaoDoServico = z.enum(['ok', 'indisponivel'])

export const respostaDaSaude = z.object({
  situacao: situacaoDoServico,
  banco: situacaoDoServico,
})

export type SituacaoDoServico = z.infer<typeof situacaoDoServico>
export type RespostaDaSaude = z.infer<typeof respostaDaSaude>
