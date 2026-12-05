import { respostaDaSaude } from '@prato-cheio/contratos'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { SaudeService } from './saude.service.js'

function servicoComBanco(consulta: () => Promise<unknown>) {
  const prisma = { $queryRaw: vi.fn(consulta) } as unknown as PrismaService
  return new SaudeService(prisma)
}

describe('SaudeService', () => {
  it('responde ok quando o banco responde', async () => {
    // Arrange
    const servico = servicoComBanco(() => Promise.resolve([{ '?column?': 1 }]))

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(resposta).toEqual({ situacao: 'ok', banco: 'ok' })
  })

  it('marca o banco como indisponível sem expor o erro', async () => {
    // Arrange
    const servico = servicoComBanco(() => Promise.reject(new Error('senha inválida em 10.0.0.5')))

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(resposta).toEqual({ situacao: 'ok', banco: 'indisponivel' })
  })

  it('segue o contrato compartilhado', async () => {
    // Arrange
    const servico = servicoComBanco(() => Promise.resolve([]))

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(respostaDaSaude.safeParse(resposta).success).toBe(true)
  })
})
