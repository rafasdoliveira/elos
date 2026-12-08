import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  StandardSchemaValidationPipe,
} from '@nestjs/common'
import {
  confirmacaoDeEmail,
  entrada,
  novaSenha,
  pedidoDeLink,
  type ConfirmacaoDeEmail,
  type Entrada,
  type NovaSenha,
  type PedidoDeLink,
  type RespostaDaSessao,
} from '@elos/contratos'
import { Throttle } from '@nestjs/throttler'
import type { Request, Response } from 'express'

import {
  apagarCookies,
  COOKIE_DE_RENOVACAO,
  gravarCookies,
} from '../../compartilhado/sessao/cookies.js'
import { Publica, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { AuthService } from './auth.service.js'

const QUINZE_MINUTOS_MS = 15 * 60 * 1000
const UMA_HORA_MS = 60 * 60 * 1000
const validar = new StandardSchemaValidationPipe({ transform: true })

// Reenvio do link de confirmação e pedido de nova senha somam no mesmo contador por IP (CA-24)
const LIMITE_DOS_LINKS = {
  default: {
    limit: 5,
    ttl: UMA_HORA_MS,
    generateKey: (_ctx: unknown, ip: string) => `links-por-email-${ip}`,
  },
}

// Nenhum token vai no corpo da resposta: só nos cookies httpOnly (ADR-012)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('entrar')
  @Publica()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: QUINZE_MINUTOS_MS } })
  async entrar(
    @Body({ schema: entrada, pipes: [validar] }) dados: Entrada,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<RespostaDaSessao> {
    const sessao = await this.auth.entrar(dados)
    gravarCookies(resposta, sessao.acesso, sessao.renovacao)
    return { perfil: sessao.perfil }
  }

  @Post('renovar')
  @Publica()
  @HttpCode(200)
  async renovar(
    @Req() requisicao: Request,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<RespostaDaSessao> {
    const token: unknown = requisicao.cookies?.[COOKIE_DE_RENOVACAO]
    const sessao = await this.auth.renovar(typeof token === 'string' ? token : undefined)
    gravarCookies(resposta, sessao.acesso, sessao.renovacao)
    return { perfil: sessao.perfil }
  }

  @Post('sair')
  @HttpCode(204)
  async sair(
    @SessaoAtual() sessao: Sessao,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<void> {
    await this.auth.sair(sessao)
    apagarCookies(resposta)
  }

  @Get('sessao')
  sessao(@SessaoAtual() sessao: Sessao): RespostaDaSessao {
    return { perfil: sessao.perfil }
  }

  @Post('confirmar-email')
  @Publica()
  @HttpCode(204)
  confirmarEmail(
    @Body({ schema: confirmacaoDeEmail, pipes: [validar] }) dados: ConfirmacaoDeEmail,
  ): Promise<void> {
    return this.auth.confirmarEmail(dados.token)
  }

  @Post('reenviar-confirmacao')
  @Publica()
  @HttpCode(202)
  @Throttle(LIMITE_DOS_LINKS)
  reenviarConfirmacao(@Body({ schema: pedidoDeLink, pipes: [validar] }) dados: PedidoDeLink): void {
    this.auth.semEsperar(this.auth.reenviarConfirmacao(dados.email), 'email.reenvio.falhou')
  }

  @Post('recuperar-senha')
  @Publica()
  @HttpCode(202)
  @Throttle(LIMITE_DOS_LINKS)
  recuperarSenha(@Body({ schema: pedidoDeLink, pipes: [validar] }) dados: PedidoDeLink): void {
    this.auth.semEsperar(this.auth.recuperarSenha(dados.email), 'email.nova-senha.falhou')
  }

  @Post('nova-senha')
  @Publica()
  @HttpCode(204)
  definirNovaSenha(@Body({ schema: novaSenha, pipes: [validar] }) dados: NovaSenha): Promise<void> {
    return this.auth.definirNovaSenha(dados)
  }
}
