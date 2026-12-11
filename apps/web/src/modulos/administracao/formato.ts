import type { ConexaoNaAuditoria, SituacaoDaOferta, SituacaoDaProposta } from '@elos/contratos'
import { ROTULOS_DAS_SITUACOES_DO_PEDIDO } from '@elos/contratos'
import {
  Ban,
  CalendarX,
  CircleCheck,
  CircleX,
  Clock,
  Link2,
  Search,
  Truck,
  Undo2,
  type LucideIcon,
} from 'lucide-react'

import type { TomDaSituacao } from '@/compartilhado/paginas/Situacao'

export const ROTULOS_DAS_OFERTAS: Record<SituacaoDaOferta, string> = {
  disponivel: 'Aguardando conexão',
  'em-proposta': 'Aguardando resposta da instituição',
  conectada: 'Conectada',
  concluida: 'Concluída',
  expirada: 'Expirada',
  cancelada: 'Cancelada',
}

export const VISUAL_DAS_OFERTAS: Record<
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

export const ROTULOS_DAS_PROPOSTAS: Record<SituacaoDaProposta, string> = {
  pendente: 'Aguardando resposta',
  aceita: 'Aceita',
  recusada: 'Recusada',
  expirada: 'Prazo vencido',
  devolvida: 'Devolvida',
}

export const VISUAL_DAS_PROPOSTAS: Record<
  SituacaoDaProposta,
  { tom: TomDaSituacao; icone: LucideIcon }
> = {
  pendente: { tom: 'alerta', icone: Clock },
  aceita: { tom: 'sucesso', icone: CircleCheck },
  recusada: { tom: 'neutro', icone: CircleX },
  expirada: { tom: 'neutro', icone: Clock },
  devolvida: { tom: 'neutro', icone: Undo2 },
}

export const ROTULOS_DAS_PRIORIDADES = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
} as const

// Na conexão aceita, a forma de chegada e o andamento atual (SPEC-032, CA-10)
export function chegadaDaConexao(
  conexao: ConexaoNaAuditoria,
): { texto: string; tom: TomDaSituacao; icone: LucideIcon } | undefined {
  if (conexao.situacao !== 'aceita') return undefined
  if (conexao.chegada === 'retirada') {
    return conexao.retiradaEm
      ? { texto: 'Retirada concluída', tom: 'sucesso', icone: CircleCheck }
      : { texto: 'Aguardando retirada', tom: 'info', icone: Clock }
  }
  if (conexao.chegada === 'entrega') {
    if (conexao.entregueEm) return { texto: 'Entregue', tom: 'sucesso', icone: CircleCheck }
    const texto = conexao.situacaoDaEntrega
      ? ROTULOS_DAS_SITUACOES_DO_PEDIDO[conexao.situacaoDaEntrega]
      : 'Entrega'
    return { texto, tom: 'info', icone: Truck }
  }
  return undefined
}
