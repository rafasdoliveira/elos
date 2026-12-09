import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common'
import { InjectThrottlerStorage, ThrottlerException, ThrottlerStorage } from '@nestjs/throttler'
import type { Request } from 'express'

const UMA_HORA_MS = 60 * 60 * 1000
const LIMITE_POR_HORA = 5

// Um limite só para o cadastro de doador e o de instituição (SPEC-004, CA-26): o @Throttle conta
// cada rota à parte, e trocar o tipo de cadastro dobraria as tentativas de abuso
@Injectable()
export class LimiteDeCadastros implements CanActivate {
  // ThrottlerStorage é também uma interface: sem o token, o tsc grava Object e o Nest não a acha
  constructor(@InjectThrottlerStorage() private readonly armazenamento: ThrottlerStorage) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const requisicao = contexto.switchToHttp().getRequest<Request>()
    const { isBlocked } = await this.armazenamento.increment(
      `cadastros:${requisicao.ip ?? ''}`,
      UMA_HORA_MS,
      LIMITE_POR_HORA,
      UMA_HORA_MS,
      'cadastros',
    )
    if (isBlocked) throw new ThrottlerException()
    return true
  }
}
