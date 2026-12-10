import { Body, Controller, Delete, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DE_ENTRADA_DO_OPERADOR_RECUSADA,
  entradaDoOperador,
  type EntradaDoOperador,
  type SessaoDoOperador,
} from '@elos/contratos'
import { Throttle, ThrottlerGuard } from '@nestjs/throttler'
import type { CookieOptions, Request, Response } from 'express'

import { SemChaveDeApi } from '../../compartilhado/acesso/rota-do-operador.js'
import { validar } from '../../compartilhado/erros/validar.js'
import { COOKIE_DA_SESSAO, GuardaDaSessao, GuardaDeOrigem, tokenDaSessao } from './guardas.js'
import { DURACAO_DA_SESSAO_MS, SessaoService } from './sessao.service.js'

const QUINZE_MINUTOS_MS = 15 * 60 * 1000

@Controller('operador/sessao')
@SemChaveDeApi()
@UseGuards(GuardaDeOrigem)
export class SessaoController {
  private readonly cookie: CookieOptions

  constructor(
    private readonly sessoes: SessaoService,
    config: ConfigService,
  ) {
    // Sem Secure só no ambiente local, que roda em http (ADR-012)
    const local = (config.get<string>('AMBIENTE') ?? 'local') === 'local'
    this.cookie = { httpOnly: true, sameSite: 'strict', secure: !local, path: '/operador' }
  }

  // 10 tentativas por IP a cada 15 minutos, como o login da api (ADR-012)
  @Post()
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: QUINZE_MINUTOS_MS } })
  async entrar(
    @Body({ schema: entradaDoOperador, pipes: [validar(MENSAGEM_DE_ENTRADA_DO_OPERADOR_RECUSADA)] })
    corpo: EntradaDoOperador,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<SessaoDoOperador> {
    const token = await this.sessoes.entrar(corpo, new Date())
    resposta.cookie(COOKIE_DA_SESSAO, token, { ...this.cookie, maxAge: DURACAO_DA_SESSAO_MS })
    return { usuario: this.sessoes.usuario }
  }

  @Get()
  @UseGuards(GuardaDaSessao)
  sessao(): SessaoDoOperador {
    return { usuario: this.sessoes.usuario }
  }

  @Delete()
  @HttpCode(204)
  async sair(
    @Req() requisicao: Request,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<void> {
    await this.sessoes.sair(tokenDaSessao(requisicao))
    resposta.clearCookie(COOKIE_DA_SESSAO, this.cookie)
  }
}
