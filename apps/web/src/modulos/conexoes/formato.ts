import type { MotivoDaDevolucao, PropostaNaLista, SituacaoDaProposta } from '@elos/contratos'
import { CircleCheck, CircleX, Clock, type LucideIcon, Truck } from 'lucide-react'

import type { TomDaSituacao } from '@/compartilhado/paginas/Situacao'

const ROTULOS_DAS_SITUACOES: Record<
  Exclude<SituacaoDaProposta, 'pendente' | 'devolvida'>,
  string
> = {
  aceita: 'Aceita',
  recusada: 'Recusada',
  expirada: 'Prazo vencido',
}

// A entrega mais cara também espera uma resposta (SPEC-026, CA-7)
export function pendentesPorPrazo(propostas: PropostaNaLista[]): PropostaNaLista[] {
  const valor = propostas.filter((proposta) => proposta.aguardaValor)
  const pendentes = propostas
    .filter((proposta) => proposta.situacao === 'pendente' && !proposta.aguardaValor)
    .sort((a, b) => a.prazo.localeCompare(b.prazo))
  return [...valor, ...pendentes]
}

export function emAndamento(proposta: PropostaNaLista): boolean {
  return (
    proposta.situacao === 'aceita' &&
    !proposta.aguardaValor &&
    !proposta.retiradaEm &&
    !proposta.entregueEm
  )
}

export function visualDaResposta(proposta: PropostaNaLista): {
  tom: TomDaSituacao
  icone: LucideIcon
} {
  if (emAndamento(proposta)) return { tom: 'info', icone: Truck }
  if (proposta.situacao === 'aceita') return { tom: 'sucesso', icone: CircleCheck }
  return { tom: 'neutro', icone: proposta.situacao === 'expirada' ? Clock : CircleX }
}

export const AVISO_DO_ACEITE = 'Proposta aceita.'
export const AVISO_DA_RECUSA = 'Proposta recusada. A doação vai para outra instituição.'
export const AVISO_DA_DESISTENCIA = 'Você desistiu da doação. Ela vai para outra instituição.'

const ROTULOS_DA_DEVOLUCAO: Record<MotivoDaDevolucao, string> = {
  prazo: 'Passou para outra instituição',
  validade: 'Validade vencida',
  desistencia: 'Você desistiu',
}

const FRASES_DA_DEVOLUCAO: Record<MotivoDaDevolucao, string> = {
  prazo:
    'A entrega não saiu a tempo, e a doação passou para outra instituição. Isso não reduz a sua pontuação.',
  validade: 'A validade da doação terminou antes da entrega. Isso não reduz a sua pontuação.',
  desistencia: 'Você desistiu desta doação.',
}

type Respondida = Pick<PropostaNaLista, 'situacao' | 'motivoDaDevolucao'>

// Na lista, o rótulo curto; no detalhe, a frase (SPEC-026, CA-20)
export function rotuloDaResposta({ situacao, motivoDaDevolucao = 'prazo' }: Respondida): string {
  if (situacao === 'pendente') return ''
  if (situacao === 'devolvida') return ROTULOS_DA_DEVOLUCAO[motivoDaDevolucao]
  return ROTULOS_DAS_SITUACOES[situacao]
}

export function fraseDaResposta(proposta: Respondida): string {
  if (proposta.situacao !== 'devolvida') return rotuloDaResposta(proposta)
  return FRASES_DA_DEVOLUCAO[proposta.motivoDaDevolucao ?? 'prazo']
}
