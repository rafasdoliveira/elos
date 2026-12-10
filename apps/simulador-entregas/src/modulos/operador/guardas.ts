import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import type { Request } from 'express'

import { SessaoService } from './sessao.service.js'

export const COOKIE_DA_SESSAO = 'operador'

const METODOS_SEM_ALTERACAO = new Set(['GET', 'HEAD', 'OPTIONS'])

export function tokenDaSessao(requisicao: Request): string | undefined {
  const cookies = requisicao.cookies as Record<string, string | undefined> | undefined
  return cookies?.[COOKIE_DA_SESSAO]
}

// Defesa contra CSRF junto com o SameSite=Strict, como na api (ADR-012). O painel e a API dele
// ficam no mesmo endereço, então o Origin tem de ser o do próprio Host. Requisição sem Origin passa:
// o navegador sempre o manda num POST, e quem chega sem ele não é um formulário de outro site
@Injectable()
export class GuardaDeOrigem implements CanActivate {
  canActivate(contexto: ExecutionContext): boolean {
    const { method, headers } = contexto.switchToHttp().getRequest<Request>()
    if (METODOS_SEM_ALTERACAO.has(method) || headers.origin === undefined) return true
    let origem: string | null = null
    try {
      origem = new URL(headers.origin).host
    } catch {
      origem = null
    }
    if (origem === null || origem !== headers.host) throw new ForbiddenException()
    return true
  }
}

@Injectable()
export class GuardaDaSessao implements CanActivate {
  constructor(private readonly sessoes: SessaoService) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const requisicao = contexto.switchToHttp().getRequest<Request>()
    if (await this.sessoes.valida(tokenDaSessao(requisicao), new Date())) return true
    throw new UnauthorizedException()
  }
}
