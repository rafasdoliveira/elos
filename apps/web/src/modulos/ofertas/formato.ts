import type { CategoriaDaOferta, ModoDaOferta, SituacaoDaOferta } from '@elos/contratos'

export const ROTULOS_DAS_CATEGORIAS: Record<CategoriaDaOferta, string> = {
  alimentos: 'Alimentos',
  higiene: 'Produtos de higiene',
  limpeza: 'Materiais de limpeza',
  outros: 'Outros',
  medicamentos: 'Medicamentos',
}

export const ROTULOS_DOS_MODOS: Record<ModoDaOferta, string> = {
  moto: 'Entrega de moto',
  carro: 'Entrega de carro',
  retirada: 'Só retirada',
}

export const ROTULOS_DAS_SITUACOES: Record<SituacaoDaOferta, string> = {
  disponivel: 'Aguardando conexão',
  expirada: 'Expirada',
  cancelada: 'Cancelada',
}

// A validade já é o dia em Fortaleza (AAAA-MM-DD): só muda o formato, sem passar por fuso
export function dataDaValidade(validade: string): string {
  const [ano, mes, dia] = validade.split('-')
  return `${dia}/${mes}/${ano}`
}

export function itensPorExtenso(itens: number): string {
  return itens === 1 ? '1 item' : `${itens} itens`
}
