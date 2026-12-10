import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { WebhooksService } from './webhooks.service.js'

function montar(segredo: string | undefined) {
  const valores: Record<string, string | undefined> = {
    SIMULADOR_SEGREDO_DO_WEBHOOK: segredo,
    ENTREGAS_URL: 'http://entregas.invalid',
  }
  const config = {
    get: (chave: string) => valores[chave],
    getOrThrow: (chave: string) => valores[chave],
  }
  const logger = { setContext: vi.fn(), info: vi.fn(), warn: vi.fn() }
  return () =>
    new WebhooksService(
      {} as PrismaService,
      config as unknown as ConfigService,
      logger as unknown as PinoLogger,
    )
}

describe('WebhooksService (SPEC-023)', () => {
  it.each([undefined, 'a'.repeat(31)])('CA-15 · não sobe com o segredo %j', (segredo) => {
    // Act
    const subir = montar(segredo)

    // Assert
    expect(subir).toThrow('SIMULADOR_SEGREDO_DO_WEBHOOK precisa de 32 caracteres ou mais.')
  })

  it('CA-15 · sobe com o segredo de 32 caracteres', () => {
    // Act
    const subir = montar('a'.repeat(32))

    // Assert
    expect(subir).not.toThrow()
  })
})
