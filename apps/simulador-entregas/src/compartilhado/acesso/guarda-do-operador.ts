import { type CanActivate, HttpStatus, Injectable } from '@nestjs/common'

import { ErroDaApi } from '../erros/erro-da-api.js'

// PENDENTE: aceitar a sessão do operador da SPEC-024 (#217); até lá, fechada para todos (SPEC-027)
@Injectable()
export class GuardaDoOperador implements CanActivate {
  canActivate(): boolean {
    throw new ErroDaApi(HttpStatus.UNAUTHORIZED, 'Entre no painel para continuar.')
  }
}
