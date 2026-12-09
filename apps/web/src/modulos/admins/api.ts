import {
  administrador,
  administradores,
  type AceiteDoConvite,
  type Administrador,
  type ConviteDeAdmin,
} from '@elos/contratos'

import { buscar, enviar, enviarSemResposta } from '@/compartilhado/api'

// Rotas da SPEC-009

export function buscarAdministradores(signal?: AbortSignal): Promise<Administrador[]> {
  return buscar('/admins', administradores, { signal })
}

export function convidarAdmin(dados: ConviteDeAdmin): Promise<Administrador> {
  return enviar('/admins/convites', dados, administrador)
}

export function desativarAdmin(id: string): Promise<void> {
  return enviarSemResposta(`/admins/${encodeURIComponent(id)}/desativacao`, undefined)
}

export function aceitarConvite(dados: AceiteDoConvite): Promise<void> {
  return enviarSemResposta('/auth/aceitar-convite', dados)
}
