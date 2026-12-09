import type {
  NecessidadeDaInstituicao,
  PrioridadeDaNecessidade,
  SituacaoDaNecessidade,
  UnidadeDaNecessidade,
} from '@elos/contratos'

import { dataEmFortaleza } from '@/compartilhado/horario'

// Na ordem das abas da tela 2.6 (CA-11)
export const ABAS: { situacao: SituacaoDaNecessidade; rotulo: string }[] = [
  { situacao: 'aberta', rotulo: 'Abertas' },
  { situacao: 'em-andamento', rotulo: 'Em andamento' },
  { situacao: 'atendida', rotulo: 'Atendidas' },
  { situacao: 'encerrada', rotulo: 'Encerradas' },
]

export const ROTULOS_DAS_PRIORIDADES: Record<PrioridadeDaNecessidade, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
}

export const UNIDADES: UnidadeDaNecessidade[] = ['kg', 'litros', 'unidades', 'pacotes', 'caixas']

export function prioridadePorExtenso(prioridade: PrioridadeDaNecessidade): string {
  return `Prioridade ${ROTULOS_DAS_PRIORIDADES[prioridade].toLowerCase()}`
}

// "40 de 60 pacotes" (CA-12)
export function quantidadeAtendida(necessidade: NecessidadeDaInstituicao): string {
  return `${necessidade.atendido} de ${necessidade.quantidade} ${necessidade.unidade}`
}

// A data-limite já é o dia em Fortaleza (AAAA-MM-DD): só muda o formato, sem passar por fuso
export function dataDoDia(dia: string): string {
  const [ano, mes, data] = dia.split('-')
  return `${data}/${mes}/${ano}`
}

// CA-14
export function textoDoEncerramento(necessidade: NecessidadeDaInstituicao): string | null {
  if (!necessidade.encerradaEm || !necessidade.motivoDoEncerramento) return null
  const quem =
    necessidade.motivoDoEncerramento === 'instituicao' ? 'pela instituição' : 'pela data-limite'
  return `Encerrada ${quem} em ${dataEmFortaleza(necessidade.encerradaEm)}`
}
