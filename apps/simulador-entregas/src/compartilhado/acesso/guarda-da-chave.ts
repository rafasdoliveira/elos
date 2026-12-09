import { createHash, timingSafeEqual } from 'node:crypto'

import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MENSAGEM_DE_CHAVE_INVALIDA } from '@elos/contratos'
import type { Request } from 'express'

import { ErroDaApi } from '../erros/erro-da-api.js'

const TAMANHO_MINIMO = 32

function resumo(valor: string): Buffer {
  return createHash('sha256').update(valor).digest()
}

// Vale para toda rota: só o serviço de entregas chama esta API (SPEC-017, CA-18)
@Injectable()
export class GuardaDaChave implements CanActivate {
  private readonly esperado: Buffer

  constructor(config: ConfigService) {
    const chave = config.get<string>('SIMULADOR_CHAVE_DE_API') ?? ''
    if (chave.length < TAMANHO_MINIMO) {
      throw new Error(`SIMULADOR_CHAVE_DE_API precisa de ${TAMANHO_MINIMO} caracteres ou mais.`)
    }
    this.esperado = resumo(`Bearer ${chave}`)
  }

  canActivate(contexto: ExecutionContext): boolean {
    const { authorization } = contexto.switchToHttp().getRequest<Request>().headers
    // Os resumos têm o mesmo tamanho: a comparação não revela o da chave nem onde ela difere
    if (timingSafeEqual(resumo(authorization ?? ''), this.esperado)) return true
    throw new ErroDaApi(HttpStatus.UNAUTHORIZED, MENSAGEM_DE_CHAVE_INVALIDA)
  }
}
