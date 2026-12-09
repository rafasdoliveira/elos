import { HttpStatus, StandardSchemaValidationPipe } from '@nestjs/common'

import { ErroDaApi } from './erro-da-api.js'

export function validar(mensagem: string): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    transform: true,
    exceptionFactory: () => new ErroDaApi(HttpStatus.BAD_REQUEST, mensagem),
  })
}
