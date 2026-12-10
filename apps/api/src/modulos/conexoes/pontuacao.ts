import {
  VALORES_INICIAIS_DA_PONTUACAO,
  categoriaAceitaPelaFrente,
  type CategoriaDaNecessidade,
  type FrenteDeAtuacao,
  type PesosDaPontuacao,
  type ValoresDaPontuacao,
} from '@elos/contratos'

// Regras da pontuação da conexão (SPEC-010, ADR-019). Funções puras: o service busca os dados no
// banco e grava a decisão

// Os valores iniciais da SPEC-010; os que valem são os da configuração do admin (SPEC-021)
export const PESOS = VALORES_INICIAIS_DA_PONTUACAO.pesos

const UMA_HORA = 60 * 60 * 1000
const UM_DIA = 24 * UMA_HORA
const NOTA_DA_PRIORIDADE = { alta: 100, media: 60, baixa: 20 } as const
// Índice: quantos dos 5 primeiros dígitos do CEP são iguais
const NOTA_DA_PROXIMIDADE = [0, 0, 25, 50, 75, 100] as const

export type Prioridade = keyof typeof NOTA_DA_PRIORIDADE

export interface Componentes {
  prioridade: number
  urgencia: number
  proximidade: number
  equidade: number
}

export interface Historico {
  // null: a instituição nunca aceitou uma doação
  diasSemDoacao: number | null
  aceitasEm30Dias: number
}

export interface Candidata {
  necessidadeId: string
  instituicaoId: string
  criadaEm: Date
  prioridade: Prioridade
  cep: string | null
  frente: FrenteDeAtuacao
  historico: Historico
}

export interface OfertaParaConectar {
  categoria: CategoriaDaNecessidade
  // AAAA-MM-DD, o dia em Fortaleza
  validade: string
  cep: string | null
}

// Genérica: quem chama recebe de volta a candidata com os dados que juntou a ela
export interface Escolha<C extends Candidata = Candidata> {
  candidata: C
  componentes: Componentes
  pontuacao: number
}

// Dias de um dia (AAAA-MM-DD) a outro
export function diasAte(hoje: string, dia: string): number {
  return Math.round((Date.parse(`${dia}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / UM_DIA)
}

export function notaDaUrgencia(diasAteAValidade: number): number {
  if (diasAteAValidade <= 0) return 100
  if (diasAteAValidade >= 7) return 0
  return Math.round((100 * (7 - diasAteAValidade)) / 7)
}

// null quando falta o CEP de um dos lados
function digitosIguais(a: string | null, b: string | null): number | null {
  if (!a || !b) return null
  const x = a.replace(/\D/g, '')
  const y = b.replace(/\D/g, '')
  let iguais = 0
  while (iguais < 5 && iguais < x.length && x[iguais] === y[iguais]) iguais++
  return iguais
}

export function notaDaProximidade(cepDoDoador: string | null, cep: string | null): number {
  const iguais = digitosIguais(cepDoDoador, cep)
  return iguais === null ? 0 : (NOTA_DA_PROXIMIDADE[iguais] ?? 0)
}

export function notaDaEquidade({ diasSemDoacao, aceitasEm30Dias }: Historico): number {
  const tempo = diasSemDoacao === null || diasSemDoacao >= 30 ? 100 : (100 * diasSemDoacao) / 30
  const volume = Math.max(0, 100 - 20 * aceitasEm30Dias)
  return Math.round((tempo + volume) / 2)
}

export function componentesDa(
  oferta: OfertaParaConectar,
  candidata: Candidata,
  hoje: string,
): Componentes {
  return {
    prioridade: NOTA_DA_PRIORIDADE[candidata.prioridade],
    urgencia: notaDaUrgencia(diasAte(hoje, oferta.validade)),
    proximidade: notaDaProximidade(oferta.cep, candidata.cep),
    equidade: notaDaEquidade(candidata.historico),
  }
}

// Sobre os componentes já arredondados, que são os gravados e mostrados (CA-4)
export function pontuacao(c: Componentes, pesos: PesosDaPontuacao = PESOS): number {
  return Math.round(
    (pesos.prioridade * c.prioridade +
      pesos.urgencia * c.urgencia +
      pesos.proximidade * c.proximidade +
      pesos.equidade * c.equidade) /
      100,
  )
}

// Menos dígitos iguais que os da configuração, a necessidade fica fora: faz o papel da distância
// máxima de entrega (ADR-019, SPEC-021)
function concorre(oferta: OfertaParaConectar, candidata: Candidata, digitosDoCep: number): boolean {
  if (!categoriaAceitaPelaFrente(oferta.categoria, candidata.frente)) return false
  const iguais = digitosIguais(oferta.cep, candidata.cep)
  return iguais === null || iguais >= digitosDoCep
}

export function escolher<C extends Candidata>(
  oferta: OfertaParaConectar,
  candidatas: readonly C[],
  hoje: string,
  valores: ValoresDaPontuacao = VALORES_INICIAIS_DA_PONTUACAO,
): Escolha<C> | null {
  let melhor: Escolha<C> | null = null
  for (const candidata of candidatas) {
    if (!concorre(oferta, candidata, valores.digitosDoCep)) continue
    const componentes = componentesDa(oferta, candidata, hoje)
    const escolha = { candidata, componentes, pontuacao: pontuacao(componentes, valores.pesos) }
    // Empate: a necessidade registrada primeiro (ADR-019)
    if (
      !melhor ||
      escolha.pontuacao > melhor.pontuacao ||
      (escolha.pontuacao === melhor.pontuacao && candidata.criadaEm < melhor.candidata.criadaEm)
    ) {
      melhor = escolha
    }
  }
  return melhor
}

// Perecível: a validade vence em até 3 dias, contando hoje. Os prazos são os da configuração, que
// não aceita menos que os mínimos do ADR-026 (2 horas; as demais, 24)
export function prazoParaResponder(
  validade: string,
  hoje: string,
  valores: ValoresDaPontuacao = VALORES_INICIAIS_DA_PONTUACAO,
): number {
  const horas =
    diasAte(hoje, validade) <= 2 ? valores.prazoPereciveisHoras : valores.prazoDemaisHoras
  return horas * UMA_HORA
}
