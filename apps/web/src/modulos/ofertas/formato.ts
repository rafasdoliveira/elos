import type { ModoDaOferta, SituacaoDaOferta } from '@elos/contratos'

export const ROTULOS_DOS_MODOS: Record<ModoDaOferta, string> = {
  moto: 'Entrega de moto',
  carro: 'Entrega de carro',
  retirada: 'Só retirada',
}

export const ROTULOS_DAS_SITUACOES: Record<SituacaoDaOferta, string> = {
  disponivel: 'Aguardando conexão',
  'em-proposta': 'Aguardando resposta da instituição',
  conectada: 'Conectada',
  concluida: 'Concluída',
  expirada: 'Expirada',
  cancelada: 'Cancelada',
}

// Só a oferta que chegou a uma instituição tem destino, e ele é sempre anônimo (ADR-008, SPEC-020)
export const DESTINO_ANONIMO = 'Destino: Instituição atendida pelo Elos'

export function temDestino(situacao: SituacaoDaOferta): boolean {
  return situacao === 'conectada' || situacao === 'concluida'
}

// A validade já é o dia em Fortaleza (AAAA-MM-DD): só muda o formato, sem passar por fuso
export function dataDaValidade(validade: string): string {
  const [ano, mes, dia] = validade.split('-')
  return `${dia}/${mes}/${ano}`
}

export function itensPorExtenso(itens: number): string {
  return itens === 1 ? '1 item' : `${itens} itens`
}
