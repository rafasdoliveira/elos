import { z } from 'zod'

// Resposta do GET /saude da api. O banco aparece à parte: a api pode estar no ar com o banco fora.
// A versão é a da imagem (tag sha-* ou X.Y.Z), para o pipeline conferir que o deploy subiu (ADR-032).
export const situacaoDoServico = z.enum(['ok', 'indisponivel'])

export const respostaDaSaude = z.object({
  situacao: situacaoDoServico,
  banco: situacaoDoServico,
  versao: z.string().min(1),
})

export type SituacaoDoServico = z.infer<typeof situacaoDoServico>
export type RespostaDaSaude = z.infer<typeof respostaDaSaude>
