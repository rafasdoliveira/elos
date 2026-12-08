import type { CookieOptions, Response } from 'express'

export const COOKIE_DE_ACESSO = 'acesso'
export const COOKIE_DE_RENOVACAO = 'renovacao'

export const VALIDADE_DO_ACESSO_S = 15 * 60
export const VALIDADE_DA_RENOVACAO_MS = 7 * 24 * 60 * 60 * 1000

// Os caminhos são os do navegador: o nginx e o Vite tiram o /api antes de a requisição chegar aqui.
// O renovacao só vai às rotas de /api/auth, para não viajar em toda chamada (ADR-012)
const BASE: CookieOptions = { httpOnly: true, secure: true, sameSite: 'strict' }
const ACESSO: CookieOptions = { ...BASE, path: '/api' }
const RENOVACAO: CookieOptions = { ...BASE, path: '/api/auth' }

export function gravarCookies(resposta: Response, acesso: string, renovacao: string): void {
  resposta.cookie(COOKIE_DE_ACESSO, acesso, { ...ACESSO, maxAge: VALIDADE_DO_ACESSO_S * 1000 })
  resposta.cookie(COOKIE_DE_RENOVACAO, renovacao, {
    ...RENOVACAO,
    maxAge: VALIDADE_DA_RENOVACAO_MS,
  })
}

export function apagarCookies(resposta: Response): void {
  resposta.clearCookie(COOKIE_DE_ACESSO, ACESSO)
  resposta.clearCookie(COOKIE_DE_RENOVACAO, RENOVACAO)
}
