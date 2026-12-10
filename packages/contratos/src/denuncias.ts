import { z } from 'zod'

import { autorDaMensagem } from './mensagens.js'

// Denúncia de uma mensagem da conversa da retirada e a análise pelo admin (SPEC-022, ADR-018).
// Quem denunciou aparece só como "Doador" ou "Instituição": é sempre o outro lado da mensagem

export const MENSAGEM_DE_MENSAGEM_NAO_ENCONTRADA = 'Mensagem não encontrada.'
export const MENSAGEM_DE_DENUNCIA_REPETIDA = 'Você já denunciou esta mensagem.'
export const MENSAGEM_DE_DENUNCIA_NAO_ENCONTRADA = 'Denúncia não encontrada.'
export const MENSAGEM_DE_DENUNCIA_ENCERRADA = 'Esta denúncia já foi encerrada.'
export const TEXTO_DA_MENSAGEM_REMOVIDA = 'Mensagem removida pela moderação.'

const MENSAGEM_DO_MOTIVO = 'Escolha o motivo.'
const MENSAGEM_DO_COMENTARIO = 'Escreva o comentário com até 500 caracteres.'
const MENSAGEM_DO_RESULTADO = 'Escolha o resultado.'
const MENSAGEM_DA_OBSERVACAO = 'Escreva a observação, com até 500 caracteres.'

export const motivoDaDenuncia = z.enum(['identificacao', 'desrespeito', 'outro'], {
  error: MENSAGEM_DO_MOTIVO,
})

export const ROTULOS_DOS_MOTIVOS: Record<z.infer<typeof motivoDaDenuncia>, string> = {
  identificacao: 'Tenta revelar quem é',
  desrespeito: 'Desrespeito ou ofensa',
  outro: 'Outro',
}

export const novaDenuncia = z.object({
  motivo: motivoDaDenuncia,
  // O campo vazio do formulário fica sem comentário
  comentario: z
    .string({ error: MENSAGEM_DO_COMENTARIO })
    .trim()
    .max(500, { error: MENSAGEM_DO_COMENTARIO })
    .optional()
    .transform((comentario) => comentario || undefined),
})

export const resultadoDaDenuncia = z.enum(['procedente', 'improcedente'], {
  error: MENSAGEM_DO_RESULTADO,
})

export const encerramentoDaDenuncia = z.object({
  resultado: resultadoDaDenuncia,
  observacao: z
    .string({ error: MENSAGEM_DA_OBSERVACAO })
    .trim()
    .min(1, { error: MENSAGEM_DA_OBSERVACAO })
    .max(500, { error: MENSAGEM_DA_OBSERVACAO }),
})

export const situacaoDaDenuncia = z.enum(['aberta', 'encerrada'])

// O e-mail é o do admin que encerrou, visto só por admins (CA-9)
export const encerramentoRegistrado = z.object({
  resultado: resultadoDaDenuncia,
  observacao: z.string(),
  email: z.email(),
  em: z.iso.datetime(),
})

export const denunciaNaLista = z.object({
  id: z.uuid(),
  criadaEm: z.iso.datetime(),
  motivo: motivoDaDenuncia,
  denunciante: autorDaMensagem,
  trecho: z.string(),
  // Os 8 primeiros caracteres do id opaco da proposta, em maiúsculas (CA-6)
  conexao: z.string(),
  encerramento: encerramentoRegistrado.nullable(),
})

export const denuncias = z.array(denunciaNaLista)

// No detalhe, o admin vê o texto original, mesmo o da mensagem removida (CA-10)
export const mensagemNaAnalise = z.object({
  id: z.uuid(),
  autor: autorDaMensagem,
  texto: z.string(),
  enviadaEm: z.iso.datetime(),
  denunciada: z.boolean(),
  removida: z.boolean(),
})

export const detalheDaDenuncia = denunciaNaLista.extend({
  comentario: z.string().nullable(),
  mensagemId: z.uuid(),
  conversa: z.array(mensagemNaAnalise),
})

export type MotivoDaDenuncia = z.infer<typeof motivoDaDenuncia>
export type NovaDenuncia = z.input<typeof novaDenuncia>
export type ResultadoDaDenuncia = z.infer<typeof resultadoDaDenuncia>
export type EncerramentoDaDenuncia = z.infer<typeof encerramentoDaDenuncia>
export type SituacaoDaDenuncia = z.infer<typeof situacaoDaDenuncia>
export type DenunciaNaLista = z.infer<typeof denunciaNaLista>
export type DetalheDaDenuncia = z.infer<typeof detalheDaDenuncia>
export type MensagemNaAnalise = z.infer<typeof mensagemNaAnalise>
