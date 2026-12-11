import { z } from 'zod'

// Mensagens para combinar a retirada (SPEC-013, ADR-018). Cada lado aparece só como "Doador" ou
// "Instituição": nada de id de conta, nome, e-mail ou CNPJ (ADR-008, CA-6)

export const MENSAGEM_DE_CONTATO_BLOQUEADO =
  'Mensagem não enviada: não compartilhe telefone, e-mail, CNPJ ou links. Combine só o dia e o horário.'
export const MENSAGEM_DO_TEXTO = 'Escreva a mensagem, com até 500 caracteres.'
export const MENSAGEM_SEM_RETIRADA_A_COMBINAR = 'Não há retirada a combinar para esta doação.'
export const MENSAGEM_DE_RETIRADA_CONCLUIDA = 'A retirada já foi concluída.'

// Telefone e CNPJ: 8 ou mais dígitos num trecho só de dígitos, espaços, pontos, hífens e parênteses
const TRECHO_NUMERICO = /[\d\s.()-]+/g
// Um caractere antes do @, um nome sem ponto, o ponto e mais um caractere: o mesmo que
// usuario@dominio.tld, sem quantificadores que se sobreponham, para o custo ser linear (#272)
const EMAIL = /[^\s@]@[^\s@.]+\.[^\s@.]/
const ENDERECO_WEB = /https?:\/\/|www\./i
// Só os domínios mais comuns: com qualquer terminação, "ok.combinado" seria bloqueado
const DOMINIO =
  /\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|br|net|org|gov|edu|io|app|dev|info|biz|me|co|xyz|site|online|store|shop)\b/i

export function temContato(texto: string): boolean {
  const muitosDigitos = (texto.match(TRECHO_NUMERICO) ?? []).some(
    (trecho) => trecho.replace(/\D/g, '').length >= 8,
  )
  return muitosDigitos || EMAIL.test(texto) || ENDERECO_WEB.test(texto) || DOMINIO.test(texto)
}

export const textoDaMensagem = z
  .string({ error: MENSAGEM_DO_TEXTO })
  .trim()
  .min(1, { error: MENSAGEM_DO_TEXTO })
  .max(500, { error: MENSAGEM_DO_TEXTO })

// No web: o tamanho e o bloqueio, antes de enviar (CA-7, CA-8 e CA-11)
export const novaMensagem = z.object({
  texto: textoDaMensagem.refine((texto) => !temContato(texto), {
    error: MENSAGEM_DE_CONTATO_BLOQUEADO,
  }),
})

// Na api, o texto é conferido no service: o tamanho responde 400 e o bloqueio 422 (CA-9, CA-11)
export const corpoDaMensagemNaApi = z.object({ texto: z.unknown() })

export const autorDaMensagem = z.enum(['doador', 'instituicao'])

export const mensagemDaConversa = z.object({
  id: z.uuid(),
  autor: autorDaMensagem,
  // Removida: denúncia procedente; chega sem o texto (SPEC-022, CA-10)
  texto: z.string(),
  enviadaEm: z.iso.datetime(),
  // Só verdadeiro para quem denunciou: o autor não fica sabendo (SPEC-022, CA-5)
  denunciada: z.boolean(),
  removida: z.boolean(),
})

export const mensagensDaConversa = z.array(mensagemDaConversa)

export type NovaMensagem = z.infer<typeof novaMensagem>
export type CorpoDaMensagemNaApi = z.infer<typeof corpoDaMensagemNaApi>
export type AutorDaMensagem = z.infer<typeof autorDaMensagem>
export type MensagemDaConversa = z.infer<typeof mensagemDaConversa>
