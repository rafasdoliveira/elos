import { z } from 'zod'

import { emailDeAcesso, novaSenha } from './auth.js'

// Convidar, ver e desativar administradores (SPEC-009, ADR-012)

export const MENSAGEM_DE_EMAIL_COM_CONTA = 'Este e-mail já tem conta no Elos.'
export const MENSAGEM_DE_CONVITE_INVALIDO =
  'Este convite expirou ou já foi usado. Peça um novo a quem convidou você.'
export const MENSAGEM_DE_DESATIVAR_A_SI = 'Você não pode desativar a própria conta.'
export const MENSAGEM_DE_ADMIN_JA_DESATIVADO = 'Este administrador já está desativado.'
export const MENSAGEM_DE_ADMIN_NAO_ENCONTRADO = 'Administrador não encontrado.'
export const MENSAGEM_DE_CONTA_DESATIVADA = 'Esta conta foi desativada.'

// POST /admins/convites (CA-2, CA-5)
export const conviteDeAdmin = z.object({ email: emailDeAcesso })

// POST /auth/aceitar-convite: o mesmo corpo e a mesma regra de senha da nova senha (CA-6, CA-8)
export const aceiteDoConvite = novaSenha

export const situacaoDoAdministrador = z.enum(['ativo', 'desativado', 'convite-pendente'])

// O id é o da conta, ou o do convite quando ele ainda está pendente
export const administrador = z.object({
  id: z.uuid(),
  email: z.string(),
  situacao: situacaoDoAdministrador,
  // A conta da sessão, que aparece com "(você)" e sem o "Desativar" (CA-10, CA-14)
  voce: z.boolean(),
})

// GET /admins (CA-10)
export const administradores = z.array(administrador)

export type ConviteDeAdmin = z.infer<typeof conviteDeAdmin>
export type AceiteDoConvite = z.infer<typeof aceiteDoConvite>
export type SituacaoDoAdministrador = z.infer<typeof situacaoDoAdministrador>
export type Administrador = z.infer<typeof administrador>
