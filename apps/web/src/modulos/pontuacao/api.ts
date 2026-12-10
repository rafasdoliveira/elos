import {
  configuracaoDaPontuacao,
  historicoDaPontuacao,
  type ConfiguracaoDaPontuacao,
  type EdicaoDaPontuacao,
  type MudancaDaPontuacao,
} from '@elos/contratos'

import { buscar, substituir } from '@/compartilhado/api'

// Rotas da SPEC-021, só do admin

export function buscarPontuacao(signal?: AbortSignal): Promise<ConfiguracaoDaPontuacao> {
  return buscar('/pontuacao', configuracaoDaPontuacao, { signal })
}

export function salvarPontuacao(dados: EdicaoDaPontuacao): Promise<ConfiguracaoDaPontuacao> {
  return substituir('/pontuacao', dados, configuracaoDaPontuacao)
}

export function buscarHistoricoDaPontuacao(signal?: AbortSignal): Promise<MudancaDaPontuacao[]> {
  return buscar('/pontuacao/historico', historicoDaPontuacao, { signal })
}
