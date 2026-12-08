import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { perfil, type Perfil } from '@elos/contratos'
import type { Request } from 'express'

import { COOKIE_DE_ACESSO } from './cookies.js'
import { CHAVE_DE_ROTA_PUBLICA, CHAVE_DOS_PERFIS } from './decoradores.js'

export interface Sessao {
  contaId: string
  perfil: Perfil
}

export type RequisicaoComSessao = Request & { sessao?: Sessao }

// Guard global: a autorização é sempre da api (ADR-012)
@Injectable()
export class GuardaDeSessao implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const alvos = [ctx.getHandler(), ctx.getClass()]
    const exigidos = this.reflector.getAllAndOverride<Perfil[] | undefined>(CHAVE_DOS_PERFIS, alvos)
    // Perfil exigido ganha do @Publica(): um @Perfis num controller público não pode ficar aberto
    const publica = this.reflector.getAllAndOverride<boolean>(CHAVE_DE_ROTA_PUBLICA, alvos)
    if (publica && !exigidos) return true

    const requisicao = ctx.switchToHttp().getRequest<RequisicaoComSessao>()
    const sessao = await this.lerSessao(requisicao.cookies?.[COOKIE_DE_ACESSO])
    if (!sessao) throw new UnauthorizedException()

    if (exigidos && !exigidos.includes(sessao.perfil)) throw new ForbiddenException()

    requisicao.sessao = sessao
    return true
  }

  private async lerSessao(token: unknown): Promise<Sessao | null> {
    if (typeof token !== 'string' || token === '') return null
    try {
      const conteudo = await this.jwt.verifyAsync<{ sub?: unknown; perfil?: unknown }>(token, {
        algorithms: ['HS256'],
      })
      const perfilDaSessao = perfil.safeParse(conteudo.perfil)
      if (typeof conteudo.sub !== 'string' || !perfilDaSessao.success) return null
      return { contaId: conteudo.sub, perfil: perfilDaSessao.data }
    } catch {
      return null
    }
  }
}
