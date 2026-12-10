import {
  configuracaoDaSimulacao,
  respostaDaConfiguracao,
  type ConfiguracaoDaSimulacao,
  type RespostaDaConfiguracao,
} from '@elos/contratos'

import { buscar, trocar } from '@/compartilhado/api'

export function lerConfiguracao(signal?: AbortSignal): Promise<RespostaDaConfiguracao> {
  return buscar('/configuracao', respostaDaConfiguracao, { signal })
}

export function salvarConfiguracao(configuracao: ConfiguracaoDaSimulacao): Promise<void> {
  return trocar('/configuracao', configuracaoDaSimulacao.parse(configuracao))
}
