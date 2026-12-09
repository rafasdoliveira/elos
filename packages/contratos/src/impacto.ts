import { z } from 'zod'

import { categoriaDaOferta } from './ofertas.js'

// Impacto da plataforma (SPEC-014), do doador (SPEC-015) e da instituição (SPEC-016). Só totais:
// nenhum id, nome, CNPJ, endereço, região nem número por doador ou instituição (ADR-008, ADR-028)

// Agregação mínima do ADR-028: abaixo disso, o período ou a categoria fica "em formação"
export const MINIMO_DA_AGREGACAO = 5

export const kgDaCategoria = z.object({
  categoria: categoriaDaOferta,
  // Sem kg quando a categoria ainda não tem o mínimo (CA-3)
  kg: z.number().nonnegative().optional(),
})

export const periodoDaPlataforma = z.discriminatedUnion('emFormacao', [
  z.object({ emFormacao: z.literal(true) }),
  z.object({
    emFormacao: z.literal(false),
    doacoes: z.number().int().nonnegative(),
    instituicoes: z.number().int().nonnegative(),
    doadores: z.number().int().nonnegative(),
    categorias: z.array(kgDaCategoria),
  }),
])

export const impactoDaPlataforma = z.object({
  mes: periodoDaPlataforma,
  total: periodoDaPlataforma,
  atualizadoEm: z.iso.datetime(),
})

// Os números da própria organização, doador ou instituição: só doações e kg (SPEC-015, SPEC-016)
export const periodoProprio = z.object({
  doacoes: z.number().int().nonnegative(),
  categorias: z.array(z.object({ categoria: categoriaDaOferta, kg: z.number().nonnegative() })),
})

export const impactoProprio = z.object({ mes: periodoProprio, total: periodoProprio })

export const periodoDoDoador = periodoProprio
export const impactoDoDoador = impactoProprio
export const impactoDaInstituicao = impactoProprio

// Uma casa decimal, sem o erro do ponto flutuante (SPEC-014, CA-9)
export function arredondarKg(kg: number): number {
  return Math.round(kg * 10) / 10
}

export type KgDaCategoria = z.infer<typeof kgDaCategoria>
export type PeriodoDaPlataforma = z.infer<typeof periodoDaPlataforma>
export type ImpactoDaPlataforma = z.infer<typeof impactoDaPlataforma>
export type PeriodoProprio = z.infer<typeof periodoProprio>
export type ImpactoProprio = z.infer<typeof impactoProprio>
export type PeriodoDoDoador = z.infer<typeof periodoDoDoador>
export type ImpactoDoDoador = z.infer<typeof impactoDoDoador>
export type ImpactoDaInstituicao = z.infer<typeof impactoDaInstituicao>
