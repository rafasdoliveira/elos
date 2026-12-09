import { z } from 'zod'

// Entrar, sessão e recuperação do acesso (SPEC-002, ADR-012)

export const perfil = z.enum(['admin', 'instituicao', 'empresa'])

const obrigatorio = { error: 'Campo obrigatório.' }

// O cadastro grava o e-mail em minúsculas; aqui ele chega igual, com ou sem maiúsculas e espaços
export const emailDeAcesso = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, obrigatorio)
  .pipe(z.email({ error: 'Informe um e-mail válido.' }))

// Os limites de tamanho evitam gastar argon2 e consulta com corpos enormes
const token = z.string().min(1).max(128)

export const entrada = z.object({
  email: emailDeAcesso,
  senha: z.string().min(1, obrigatorio).max(256),
})

// Reenviar o link de confirmação e pedir o link de nova senha
export const pedidoDeLink = z.object({ email: emailDeAcesso })

export const confirmacaoDeEmail = z.object({ token })

export const novaSenha = z.object({
  token,
  senha: z.string().min(10, { error: 'A senha precisa ter pelo menos 10 caracteres.' }).max(256),
})

export const respostaDaSessao = z.object({ perfil })

// O web mostra o botão "Reenviar link" só com esta recusa (CA-4); por isso a mensagem é compartilhada
export const MENSAGEM_DE_EMAIL_NAO_CONFIRMADO =
  'Confirme seu e-mail para entrar. Enviamos o link para o e-mail de acesso.'

export type Perfil = z.infer<typeof perfil>
export type Entrada = z.infer<typeof entrada>
export type PedidoDeLink = z.infer<typeof pedidoDeLink>
export type ConfirmacaoDeEmail = z.infer<typeof confirmacaoDeEmail>
export type NovaSenha = z.infer<typeof novaSenha>
export type RespostaDaSessao = z.infer<typeof respostaDaSessao>
