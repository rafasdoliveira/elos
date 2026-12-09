import { createHash, randomBytes } from 'node:crypto'

// Tokens de link e de sessão: o token vai ao e-mail ou ao cookie, e só o hash fica no banco
// (SPEC-002, SPEC-009)

export function novoToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
