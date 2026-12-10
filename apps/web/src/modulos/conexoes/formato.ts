import type { MotivoDaDevolucao, PropostaNaLista, SituacaoDaProposta } from '@elos/contratos'

const ROTULOS_DAS_SITUACOES: Record<
  Exclude<SituacaoDaProposta, 'pendente' | 'devolvida'>,
  string
> = {
  aceita: 'Aceita',
  recusada: 'Recusada',
  expirada: 'Prazo vencido',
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
