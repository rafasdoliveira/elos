import { z } from 'zod'

// Formato do trace id do W3C, que o nginx gera e a api aceita ou gera (ADR-014)
export const traceId = z.string().regex(/^[0-9a-f]{32}$/)

// Corpo de toda resposta de erro da api. A mensagem pode ir para a tela; detalhe técnico nunca
export const respostaDeErro = z.object({
  status: z.number().int(),
  mensagem: z.string().min(1),
  traceId,
})

export type RespostaDeErro = z.infer<typeof respostaDeErro>
