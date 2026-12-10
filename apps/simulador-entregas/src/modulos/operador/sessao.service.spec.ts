import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { SessaoService } from './sessao.service.js'

const HASH = '$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHQ$aGFzaGhhc2hoYXNo'

function montar(usuario: string | undefined, hash: string | undefined) {
  const valores: Record<string, string | undefined> = {
    SIMULADOR_OPERADOR_USUARIO: usuario,
    SIMULADOR_OPERADOR_SENHA_HASH: hash,
  }
  const config = { get: (chave: string) => valores[chave] }
  const logger = { setContext: vi.fn() }
  return () =>
    new SessaoService(
      {} as PrismaService,
      config as unknown as ConfigService,
      logger as unknown as PinoLogger,
    )
}

describe('SessaoService (SPEC-024)', () => {
  it.each([
    ['sem usuário', undefined, HASH],
    ['com o usuário em branco', '  ', HASH],
    ['sem o hash', 'operador', undefined],
    ['com a senha sem hash', 'operador', 'senha-em-texto'],
    ['com um hash que não é argon2id', 'operador', '$argon2i$v=19$m=4096,t=3,p=1$abc$def'],
    ['com o hash cortado', 'operador', '$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHQ'],
  ])('CA-8 · não sobe %s', (_caso, usuario, hash) => {
    // Act
    const subir = montar(usuario, hash)

    // Assert
    expect(subir).toThrow(
      'Configure SIMULADOR_OPERADOR_USUARIO e SIMULADOR_OPERADOR_SENHA_HASH (argon2id).',
    )
  })

  it('CA-8 · sobe com o usuário e o hash argon2id', () => {
    // Act
    const subir = montar('operador', HASH)

    // Assert
    expect(subir).not.toThrow()
  })
})
