import { sessaoDoOperador, type EntradaDoOperador, type SessaoDoOperador } from '@elos/contratos'

import { apagar, buscar, enviar } from '@/compartilhado/api'

export function entrar(dados: EntradaDoOperador): Promise<SessaoDoOperador> {
  return enviar('/sessao', dados, sessaoDoOperador)
}

export function lerSessao(signal?: AbortSignal): Promise<SessaoDoOperador> {
  return buscar('/sessao', sessaoDoOperador, { signal })
}

export function sair(): Promise<void> {
  return apagar('/sessao')
}
