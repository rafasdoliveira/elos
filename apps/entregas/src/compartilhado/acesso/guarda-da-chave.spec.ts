import type { ExecutionContext } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import { ErroDaApi } from '../erros/erro-da-api.js'
import { GuardaDaChave } from './guarda-da-chave.js'

const TOKEN = 't'.repeat(32)

function guarda(token: string | undefined = TOKEN) {
  return new GuardaDaChave({ get: () => token } as unknown as ConfigService)
}

function contexto(path: string, authorization?: string): ExecutionContext {
  const requisicao = { path, headers: authorization ? { authorization } : {} }
  return {
    switchToHttp: () => ({ getRequest: () => requisicao }),
  } as unknown as ExecutionContext
}

describe('GuardaDaChave', () => {
  it.each(['', 'curto'])('não sobe com o token %j', (token) => {
    // Act
    const subir = () => guarda(token)

    // Assert
    expect(subir).toThrow('ENTREGAS_TOKEN precisa de 32 caracteres ou mais.')
  })

  it('deixa passar a chamada com o token de serviço', () => {
    // Act
    const passou = guarda().canActivate(contexto('/entregas', `Bearer ${TOKEN}`))

    // Assert
    expect(passou).toBe(true)
  })

  it.each(['/saude', '/provedor/eventos'])('deixa %s passar sem o token', (path) => {
    // Act
    const passou = guarda().canActivate(contexto(path))

    // Assert
    expect(passou).toBe(true)
  })

  it.each([undefined, 'Bearer outro-token'])(
    'recusa com 401 a chamada com o cabeçalho %j',
    (authorization) => {
      // Act
      const chamar = () => guarda().canActivate(contexto('/entregas', authorization))

      // Assert
      expect(chamar).toThrow(ErroDaApi)
    },
  )
})
