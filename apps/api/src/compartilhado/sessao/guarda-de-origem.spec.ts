import { ForbiddenException, type ExecutionContext } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import { GuardaDeOrigem } from './guarda-de-origem.js'

const config = { get: () => 'https://elos.exemplo.dev' } as unknown as ConfigService

function contexto(method: string, origin?: string) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ method, headers: { origin } }) }),
  } as unknown as ExecutionContext
}

describe('GuardaDeOrigem', () => {
  const guarda = new GuardaDeOrigem(config)

  it('CA-27 · recusa com 403 o POST com Origin diferente do endereço do web', () => {
    // Act
    const acao = () => guarda.canActivate(contexto('POST', 'https://outro-site.exemplo'))

    // Assert
    expect(acao).toThrow(ForbiddenException)
  })

  it('CA-27 · deixa passar o POST vindo do endereço do web', () => {
    // Act
    const resultado = guarda.canActivate(contexto('POST', 'https://elos.exemplo.dev'))

    // Assert
    expect(resultado).toBe(true)
  })

  it('CA-27 · deixa passar o GET de outra origem, que não altera dados', () => {
    // Act
    const resultado = guarda.canActivate(contexto('GET', 'https://outro-site.exemplo'))

    // Assert
    expect(resultado).toBe(true)
  })

  it('CA-27 · deixa passar o POST sem Origin, que não vem de um navegador', () => {
    // Act
    const resultado = guarda.canActivate(contexto('POST'))

    // Assert
    expect(resultado).toBe(true)
  })
})
