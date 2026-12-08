import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'
import { respostaDaSaude } from '@elos/contratos'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { SaudeService } from './saude.service.js'

function servicoCom(consulta: () => Promise<unknown>, variaveis: Record<string, string> = {}) {
  const prisma = { $queryRaw: vi.fn(consulta) } as unknown as PrismaService
  const config = { get: vi.fn((chave: string) => variaveis[chave]) } as unknown as ConfigService
  const logger = { warn: vi.fn(), setContext: vi.fn() }
  return { servico: new SaudeService(prisma, config, logger as unknown as PinoLogger), logger }
}

const bancoNoAr = () => Promise.resolve([{ '?column?': 1 }])

describe('SaudeService', () => {
  it('responde ok quando o banco responde', async () => {
    // Arrange
    const { servico } = servicoCom(bancoNoAr, { VERSAO: 'sha-1a2b3c4' })

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(resposta).toEqual({ situacao: 'ok', banco: 'ok', versao: 'sha-1a2b3c4' })
  })

  it('marca o banco como indisponível sem expor o erro', async () => {
    // Arrange
    const { servico } = servicoCom(() => Promise.reject(new Error('senha inválida em 10.0.0.5')), {
      VERSAO: '0.1.0',
    })

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(resposta).toEqual({ situacao: 'ok', banco: 'indisponivel', versao: '0.1.0' })
  })

  it('registra no log o evento que o alerta do Grafana procura quando o banco cai', async () => {
    // Arrange
    const { servico, logger } = servicoCom(() => Promise.reject(new Error('sem conexão')))

    // Act
    await servico.verificar()

    // Assert
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ evento: 'saude.banco-indisponivel' }),
      'saude.banco-indisponivel',
    )
  })

  it('não registra aviso quando o banco responde', async () => {
    // Arrange
    const { servico, logger } = servicoCom(bancoNoAr)

    // Act
    await servico.verificar()

    // Assert
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('responde a versão "desenvolvimento" quando a VERSAO não está definida', async () => {
    // Arrange
    const { servico } = servicoCom(bancoNoAr)

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(resposta.versao).toBe('desenvolvimento')
  })

  it('segue o contrato compartilhado', async () => {
    // Arrange
    const { servico } = servicoCom(() => Promise.resolve([]))

    // Act
    const resposta = await servico.verificar()

    // Assert
    expect(respostaDaSaude.safeParse(resposta).success).toBe(true)
  })
})
