import type { ComponenteDaPontuacao } from '@elos/contratos'

import type { Componentes, Prioridade } from './pontuacao.js'

// As frases da pontuação mostradas à instituição (SPEC-011, "Contratos e integrações")

const PRIORIDADE_POR_EXTENSO: Record<Prioridade, string> = {
  alta: 'alta',
  media: 'média',
  baixa: 'baixa',
}

// A nota da proximidade sai dos dígitos iguais do CEP (pontuacao.ts): 100 são 5 dígitos, 25 são 2
const FRASE_DA_PROXIMIDADE: Record<number, string> = {
  100: 'Muito perto',
  75: 'Perto',
  50: 'Mesma região',
  25: 'Região mais distante',
}

export function fraseDaUrgencia(diasAteAValidade: number): string {
  if (diasAteAValidade <= 0) return 'A validade vence hoje'
  if (diasAteAValidade === 1) return 'A validade vence amanhã'
  return `A validade vence em ${diasAteAValidade} dias`
}

export function fraseDaProximidade(nota: number): string {
  return FRASE_DA_PROXIMIDADE[nota] ?? 'Distância não informada'
}

export function fraseDaEquidade(diasSemDoacao: number | null, aceitasEm30Dias: number): string {
  const tempo =
    diasSemDoacao === null
      ? 'Nenhuma doação recebida ainda'
      : `Sem doações há ${diasSemDoacao} ${diasSemDoacao === 1 ? 'dia' : 'dias'}`
  const volume = aceitasEm30Dias === 1 ? '1 doação aceita' : `${aceitasEm30Dias} doações aceitas`
  return `${tempo}; ${volume} nos últimos 30 dias`
}

export function componentesExplicados(dados: {
  prioridadeDaNecessidade: Prioridade
  notas: Componentes
  diasAteAValidade: number
  diasSemDoacao: number | null
  aceitasEm30Dias: number
}): ComponenteDaPontuacao[] {
  const { notas } = dados
  return [
    {
      nome: 'Prioridade',
      nota: notas.prioridade,
      frase: `Prioridade ${PRIORIDADE_POR_EXTENSO[dados.prioridadeDaNecessidade]} da necessidade`,
    },
    { nome: 'Urgência', nota: notas.urgencia, frase: fraseDaUrgencia(dados.diasAteAValidade) },
    { nome: 'Proximidade', nota: notas.proximidade, frase: fraseDaProximidade(notas.proximidade) },
    {
      nome: 'Equidade',
      nota: notas.equidade,
      frase: fraseDaEquidade(dados.diasSemDoacao, dados.aceitasEm30Dias),
    },
  ]
}
