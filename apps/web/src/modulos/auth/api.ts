import {
  respostaDaSessao,
  type Entrada,
  type NovaSenha,
  type RespostaDaSessao,
} from '@elos/contratos'

import { buscar, enviar, enviarSemResposta } from '@/compartilhado/api'

// Nenhum token passa por aqui: a sessão vive nos cookies httpOnly que a api grava (ADR-012)

export function buscarSessao(signal?: AbortSignal): Promise<RespostaDaSessao> {
  return buscar('/auth/sessao', respostaDaSessao, { signal })
}

export function entrar(dados: Entrada): Promise<RespostaDaSessao> {
  return enviar('/auth/entrar', dados, respostaDaSessao)
}

export function sair(): Promise<void> {
  return enviarSemResposta('/auth/sair', {})
}

export function confirmarEmail(token: string): Promise<void> {
  return enviarSemResposta('/auth/confirmar-email', { token })
}

export function reenviarConfirmacao(email: string): Promise<void> {
  return enviarSemResposta('/auth/reenviar-confirmacao', { email })
}

export function recuperarSenha(email: string): Promise<void> {
  return enviarSemResposta('/auth/recuperar-senha', { email })
}

export function definirNovaSenha(dados: NovaSenha): Promise<void> {
  return enviarSemResposta('/auth/nova-senha', dados)
}
