import type { CategoriaDaOferta } from '@elos/contratos'

import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'

const KG = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function contagem(numero: number, singular: string, plural: string): string {
  return `${numero} ${numero === 1 ? singular : plural}`
}

// "Alimentos · 120,5 kg" ou "Alimentos · dados em formação" (SPEC-014, CA-1 e CA-3)
export function linhaDaCategoria(categoria: CategoriaDaOferta, kg?: number): string {
  const quanto = kg === undefined ? 'dados em formação' : `${KG.format(kg)} kg`
  return `${ROTULOS_DAS_CATEGORIAS[categoria]} · ${quanto}`
}
