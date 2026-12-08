import { z } from 'zod'

// Fila e decisão do admin sobre os cadastros de doador (SPEC-003, ADR-021)

// A tela reconhece por ela o cadastro que outro admin decidiu antes (CA-16)
export const MENSAGEM_DE_CADASTRO_JA_ANALISADO = 'Este cadastro já foi analisado.'

const consulta = z.enum(['feita', 'pendente'])

export const cadastroNaFila = z.object({
  // Id opaco da conta (ADR-008)
  id: z.uuid(),
  razaoSocial: z.string(),
  // Os 14 caracteres, sem máscara: a tela formata
  cnpj: z.string(),
  // ISO 8601
  enviadoEm: z.iso.datetime(),
  consulta,
})

export const filaDeCadastros = z.array(cadastroNaFila)

export const detalheDoCadastro = cadastroNaFila.extend({
  endereco: z.string(),
  cep: z.string().nullable(),
  responsavel: z.string(),
  email: z.string(),
  situacaoCadastral: z.string().nullable(),
  codigoNaturezaJuridica: z.string().nullable(),
  consultadoEm: z.iso.datetime().nullable(),
  // Só com a consulta pendente (CA-9)
  proximaTentativa: z.iso.datetime().nullable(),
})

export const recusaDeCadastro = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, { error: 'Informe o motivo da recusa.' })
    .max(500, { error: 'O motivo pode ter até 500 caracteres.' }),
})

export type CadastroNaFila = z.infer<typeof cadastroNaFila>
export type DetalheDoCadastro = z.infer<typeof detalheDoCadastro>
export type RecusaDeCadastro = z.infer<typeof recusaDeCadastro>
