import { z } from 'zod'

import { frenteDeAtuacao, type FrenteDeAtuacao } from './instituicoes.js'
import { categoriaDaOferta, hojeEmFortaleza } from './ofertas.js'

// Necessidade da instituição (SPEC-006). Doadores nunca a veem (ADR-008)

export const MENSAGEM_DE_CATEGORIA_FORA_DA_FRENTE =
  'Esta categoria não é aceita pela frente da instituição.'
export const MENSAGEM_DE_DATA_LIMITE_PASSADA = 'Escolha hoje ou uma data futura.'
export const MENSAGEM_DE_NECESSIDADE_NAO_ENCONTRADA = 'Necessidade não encontrada.'
export const MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL = 'Só necessidades abertas podem ser alteradas.'

const OBRIGATORIO = 'Campo obrigatório.'
const MAIOR_QUE_ZERO = 'Informe uma quantidade maior que zero.'

// As mesmas categorias da oferta; medicamentos segue fechada até a spec dela (ADR-020)
export const categoriaDaNecessidade = categoriaDaOferta

export const unidadeDaNecessidade = z.enum(['kg', 'litros', 'unidades', 'pacotes', 'caixas'], {
  error: OBRIGATORIO,
})

export const prioridadeDaNecessidade = z.enum(['alta', 'media', 'baixa'], { error: OBRIGATORIO })

export const situacaoDaNecessidade = z.enum(['aberta', 'em-andamento', 'atendida', 'encerrada'])

export const motivoDoEncerramento = z.enum(['instituicao', 'data-limite'])

export type CategoriaDaNecessidade = z.infer<typeof categoriaDaNecessidade>

// Decidido na SPEC-006 ("Contratos e integrações"); na saúde, medicamentos aparece fechada (CA-2)
export const CATEGORIAS_POR_FRENTE: Record<FrenteDeAtuacao, readonly CategoriaDaNecessidade[]> = {
  alimentacao: ['alimentos', 'outros'],
  saude: ['higiene', 'limpeza', 'outros', 'medicamentos'],
  'assistencia-social': ['alimentos', 'higiene', 'limpeza', 'outros'],
}

export function categoriaAceitaPelaFrente(
  categoria: CategoriaDaNecessidade,
  frente: FrenteDeAtuacao,
): boolean {
  return CATEGORIAS_POR_FRENTE[frente].includes(categoria)
}

// A data-limite de hoje ainda vale (CA-8)
export function dataLimitePassou(dataLimite: string, agora: Date): boolean {
  return dataLimite < hojeEmFortaleza(agora)
}

export function mensagemDeQuantidadeAbaixoDoAtendido(atendido: number, unidade: string): string {
  return `A quantidade não pode ser menor que o já atendido (${atendido} ${unidade}).`
}

// Registrar e editar usam o mesmo corpo (CA-1 e CA-15)
export const novaNecessidade = z.object({
  descricao: z
    .string({ error: OBRIGATORIO })
    .trim()
    .min(1, { error: OBRIGATORIO })
    .max(120, { error: 'Use até 120 caracteres.' }),
  categoria: categoriaDaNecessidade,
  // Inteira, também em kg e litros (SPEC-006, "Riscos e perguntas")
  quantidade: z
    .number({ error: OBRIGATORIO })
    .int({ error: 'Informe um número inteiro.' })
    .positive({ error: MAIOR_QUE_ZERO })
    .max(100000, { error: 'Informe uma quantidade até 100000.' }),
  unidade: unidadeDaNecessidade,
  prioridade: prioridadeDaNecessidade,
  // AAAA-MM-DD, o dia em Fortaleza; a api recusa a que já passou (CA-8)
  dataLimite: z.iso.date().optional(),
})

export const necessidadeDaInstituicao = z.object({
  id: z.uuid(),
  descricao: z.string(),
  categoria: categoriaDaNecessidade,
  quantidade: z.number().int().positive(),
  atendido: z.number().int().nonnegative(),
  unidade: unidadeDaNecessidade,
  prioridade: prioridadeDaNecessidade,
  dataLimite: z.iso.date().nullable(),
  situacao: situacaoDaNecessidade,
  // ISO 8601
  criadaEm: z.iso.datetime(),
  encerradaEm: z.iso.datetime().nullable(),
  motivoDoEncerramento: motivoDoEncerramento.nullable(),
})

export const necessidadesDaInstituicao = z.array(necessidadeDaInstituicao)

// GET /necessidades/frente: a tela mostra só as categorias da frente (CA-2)
export const frenteDaInstituicao = z.object({ frente: frenteDeAtuacao })

// GET /necessidades?situacao=<situação> (CA-11)
export const filtroDeNecessidades = situacaoDaNecessidade

export type UnidadeDaNecessidade = z.infer<typeof unidadeDaNecessidade>
export type PrioridadeDaNecessidade = z.infer<typeof prioridadeDaNecessidade>
export type SituacaoDaNecessidade = z.infer<typeof situacaoDaNecessidade>
export type MotivoDoEncerramento = z.infer<typeof motivoDoEncerramento>
export type NovaNecessidade = z.infer<typeof novaNecessidade>
export type FrenteDaInstituicao = z.infer<typeof frenteDaInstituicao>
export type NecessidadeDaInstituicao = z.infer<typeof necessidadeDaInstituicao>
