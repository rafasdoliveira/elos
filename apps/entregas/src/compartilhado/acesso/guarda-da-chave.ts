import { createHash, timingSafeEqual } from 'node:crypto'

import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MENSAGEM_DE_TOKEN_DE_SERVICO_INVALIDO } from '@elos/contratos'
import type { Request } from 'express'

import { ErroDaApi } from '../erros/erro-da-api.js'

const TAMANHO_MINIMO = 32
const ROTAS_SEM_TOKEN = ['/saude', '/provedor/eventos']

function resumo(valor: string): Buffer {
  return createHash('sha256').update(valor).digest()
}

// Só a api chama este serviço, pela rede interna, com o token de serviço do ambiente (ADR-018).
// O /saude fica aberto para o healthcheck do container, e o /provedor/eventos confere a assinatura
// do webhook no lugar do token (SPEC-023)
@Injectable()
export class GuardaDaChave implements CanActivate {
  private readonly esperado: Buffer

  constructor(config: ConfigService) {
    const token = config.get<string>('ENTREGAS_TOKEN') ?? ''
    if (token.length < TAMANHO_MINIMO) {
      throw new Error(`ENTREGAS_TOKEN precisa de ${TAMANHO_MINIMO} caracteres ou mais.`)
    }
    this.esperado = resumo(`Bearer ${token}`)
  }

  canActivate(contexto: ExecutionContext): boolean {
    const requisicao = contexto.switchToHttp().getRequest<Request>()
    if (ROTAS_SEM_TOKEN.includes(requisicao.path)) return true
    // Os resumos têm o mesmo tamanho: a comparação não revela o do token nem onde ele difere
    if (timingSafeEqual(resumo(requisicao.headers.authorization ?? ''), this.esperado)) return true
    throw new ErroDaApi(HttpStatus.UNAUTHORIZED, MENSAGEM_DE_TOKEN_DE_SERVICO_INVALIDO)
  }
}
