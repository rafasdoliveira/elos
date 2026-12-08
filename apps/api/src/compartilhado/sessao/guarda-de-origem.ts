import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Request } from 'express'

const METODOS_SEM_ALTERACAO = new Set(['GET', 'HEAD', 'OPTIONS'])

// Defesa contra CSRF junto com o SameSite=Strict (ADR-012). Requisição sem Origin passa: o navegador
// sempre manda o Origin num POST, então quem chega sem ele não é um formulário de outro site
@Injectable()
export class GuardaDeOrigem implements CanActivate {
  private readonly origemDoWeb: string

  constructor(config: ConfigService) {
    this.origemDoWeb = new URL(config.get<string>('WEB_URL') || 'http://localhost:5173').origin
  }

  canActivate(ctx: ExecutionContext): boolean {
    const { method, headers } = ctx.switchToHttp().getRequest<Request>()
    if (METODOS_SEM_ALTERACAO.has(method) || headers.origin === undefined) return true
    if (headers.origin !== this.origemDoWeb) throw new ForbiddenException()
    return true
  }
}
