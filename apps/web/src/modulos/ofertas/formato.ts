import type { ModoDaOferta, OfertaDoDoador, SituacaoDaOferta } from '@elos/contratos'
import { Ban, CalendarX, CircleCheck, Clock, Link2, type LucideIcon, Search } from 'lucide-react'

import type { TomDaSituacao } from '@/compartilhado/paginas/Situacao'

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

export const VISUAL_DAS_SITUACOES: Record<
  SituacaoDaOferta,
  { tom: TomDaSituacao; icone: LucideIcon }
> = {
  disponivel: { tom: 'neutro', icone: Search },
  'em-proposta': { tom: 'alerta', icone: Clock },
  conectada: { tom: 'info', icone: Link2 },
  concluida: { tom: 'sucesso', icone: CircleCheck },
  expirada: { tom: 'neutro', icone: CalendarX },
  cancelada: { tom: 'neutro', icone: Ban },
}

export const AVISO_DA_RETIRADA = 'Retirada confirmada. Obrigado pela doação!'

const ENCERRADAS: SituacaoDaOferta[] = ['concluida', 'expirada', 'cancelada']

// Em cada grupo, fica a ordem da api. A que vai por entrega não espera o doador: só o entregador
export function agruparOfertas(ofertas: OfertaDoDoador[]) {
  const aRetirar: OfertaDoDoador[] = []
  const ativas: OfertaDoDoador[] = []
  const encerradas: OfertaDoDoador[] = []
  for (const oferta of ofertas) {
    if (ENCERRADAS.includes(oferta.situacao)) encerradas.push(oferta)
    else if (oferta.situacao === 'conectada' && !oferta.codigoDaEntrega) aRetirar.push(oferta)
    else ativas.push(oferta)
  }
  return { aRetirar, ativas, encerradas }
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
