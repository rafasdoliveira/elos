import type { ExecutionContext } from '@nestjs/common'
import { ThrottlerException, type ThrottlerStorage } from '@nestjs/throttler'

import { LimiteDeCadastros } from './limite-de-cadastros.js'

const UMA_HORA_MS = 60 * 60 * 1000

function contexto(ip: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ ip }) }),
  } as unknown as ExecutionContext
}

function montar(bloqueado: boolean) {
  const armazenamento = {
    increment: vi.fn().mockResolvedValue({
      totalHits: 1,
      timeToExpire: 60,
      isBlocked: bloqueado,
      timeToBlockExpire: 0,
    }),
  }
  const limite = new LimiteDeCadastros(armazenamento as unknown as ThrottlerStorage)
  return { limite, armazenamento }
}

describe('LimiteDeCadastros', () => {
  it('CA-26 · conta o cadastro numa chave só por IP, de 5 por hora', async () => {
    // Arrange
    const { limite, armazenamento } = montar(false)

    // Act
    const liberado = await limite.canActivate(contexto('203.0.113.7'))

    // Assert
    expect(liberado).toBe(true)
    expect(armazenamento.increment).toHaveBeenCalledWith(
      'cadastros:203.0.113.7',
      UMA_HORA_MS,
      5,
      UMA_HORA_MS,
      'cadastros',
    )
  })

  it('CA-26 · passado o limite, recusa com 429', async () => {
    // Arrange
    const { limite } = montar(true)

    // Act
    const tentativa = limite.canActivate(contexto('203.0.113.7'))

    // Assert
    await expect(tentativa).rejects.toThrow(ThrottlerException)
  })
})
