import { z } from 'zod'

import { frenteDeAtuacao } from './instituicoes.js'

// Fila e decisão do admin sobre os cadastros de doador (SPEC-003) e de instituição (SPEC-005),
// ADR-021

// A tela reconhece por ela o cadastro que outro admin decidiu antes (CA-16)
export const MENSAGEM_DE_CADASTRO_JA_ANALISADO = 'Este cadastro já foi analisado.'

const consulta = z.enum(['feita', 'pendente'])

export const tipoDeCadastro = z.enum(['doador', 'instituicao'])

export const cadastroNaFila = z.object({
  // Id opaco da conta (ADR-008)
  id: z.uuid(),
  razaoSocial: z.string(),
  // Os 14 caracteres, sem máscara: a tela formata
  cnpj: z.string(),
  // ISO 8601
  enviadoEm: z.iso.datetime(),
  consulta,
  tipo: tipoDeCadastro,
  // Só da instituição (SPEC-005, CA-2)
  frente: frenteDeAtuacao.nullable(),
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
  // Só da instituição da frente de saúde (SPEC-005, CA-5; ADR-020)
  responsavelTecnico: z.string().nullable(),
  registroNoConselho: z.string().nullable(),
})

export const recusaDeCadastro = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, { error: 'Informe o motivo da recusa.' })
    .max(500, { error: 'O motivo pode ter até 500 caracteres.' }),
})

export type TipoDeCadastro = z.infer<typeof tipoDeCadastro>
export type CadastroNaFila = z.infer<typeof cadastroNaFila>
export type DetalheDoCadastro = z.infer<typeof detalheDoCadastro>
export type RecusaDeCadastro = z.infer<typeof recusaDeCadastro>
