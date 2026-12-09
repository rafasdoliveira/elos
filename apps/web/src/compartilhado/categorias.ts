import type { CategoriaDaOferta } from '@elos/contratos'

// As mesmas categorias na oferta (SPEC-007) e na necessidade (SPEC-006)
export const ROTULOS_DAS_CATEGORIAS: Record<CategoriaDaOferta, string> = {
  alimentos: 'Alimentos',
  higiene: 'Produtos de higiene',
  limpeza: 'Materiais de limpeza',
  outros: 'Outros',
  medicamentos: 'Medicamentos',
}
