import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { PontuacaoService } from '../pontuacao/pontuacao.service.js'
import { ConexoesService, dataEHora } from './conexoes.service.js'

const OFERTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const NECESSIDADE = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const PROPOSTA = '9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a'
const CONTA = '0f1e2d3c-4b5a-4968-8776-655443322110'
// 10/12/2026 12:00 em Fortaleza
const AGORA = new Date('2026-12-10T15:00:00Z')

function montar() {
  const tx = {
    oferta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    necessidade: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    proposta: {
      create: vi.fn().mockResolvedValue({ id: PROPOSTA }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const prisma = {
    $transaction: vi.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    oferta: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({
        produto: 'Pão francês',
        categoria: 'alimentos',
        validade: new Date('2026-12-11T00:00:00Z'),
        doador: { cep: '60110-200' },
        propostas: [],
        _count: { itens: 1 },
      }),
    },
    necessidade: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: NECESSIDADE,
          criadaEm: new Date('2026-12-01T10:00:00Z'),
          prioridade: 'alta',
          instituicaoId: 'i1',
          instituicao: {
            cep: '60110-100',
            frente: 'alimentacao',
            contaId: CONTA,
            conta: { email: 'contato@associacao-exemplo.org.br' },
          },
        },
      ]),
    },
    proposta: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    // Nenhuma versão salva: valem os valores iniciais da SPEC-010 (SPEC-021)
    configuracaoDaPontuacao: { findFirst: vi.fn().mockResolvedValue(null) },
  }
  const email = { enviar: vi.fn().mockResolvedValue(undefined) }
  const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
  const logger = { error: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue('https://elos.exemplo') }
  const service = new ConexoesService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
    email as unknown as EnvioDeEmail,
    config as unknown as ConfigService,
    new PontuacaoService(
      prisma as unknown as PrismaService,
      registro as unknown as RegistroDeAcoes,
    ),
    logger as unknown as PinoLogger,
  )
  return { service, prisma, tx, email, registro, logger }
}

describe('ConexoesService.propor', () => {
  it('CA-8 · grava a proposta com o prazo de 2 horas para a oferta perecível', async () => {
    // Arrange
    const { service, tx } = montar()

    // Act
    await service.propor(OFERTA, AGORA)

    // Assert
    expect(tx.proposta.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ofertaId: OFERTA,
          necessidadeId: NECESSIDADE,
          prazo: new Date('2026-12-10T17:00:00Z'),
        }),
      }),
    )
  })

  it('CA-9 · se a necessidade saiu de aberta no meio da gravação, não cria a proposta', async () => {
    // Arrange
    const { service, tx, email } = montar()
    tx.necessidade.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const proposta = await service.propor(OFERTA, AGORA)

    // Assert
    expect(proposta).toBeNull()
    expect(tx.proposta.create).not.toHaveBeenCalled()
    expect(email.enviar).not.toHaveBeenCalled()
  })

  it('CA-10 · o texto traz o prazo no horário de Fortaleza e o link da proposta', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.propor(OFERTA, AGORA)

    // Assert
    const [[mensagem]] = email.enviar.mock.calls as [[{ texto: string }]]
    expect(mensagem.texto).toContain('Responda até 10/12/2026 14:00.')
    expect(mensagem.texto).toContain(`https://elos.exemplo/instituicao/propostas/${PROPOSTA}`)
  })

  it('CA-11 · com o e-mail falhando, a proposta continua criada e o log leva só o id da conta', async () => {
    // Arrange
    const { service, email, logger } = montar()
    email.enviar.mockRejectedValue(new Error('fora do ar'))

    // Act
    const proposta = await service.propor(OFERTA, AGORA)

    // Assert
    expect(proposta).toBe(PROPOSTA)
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.proposta.falhou', contaId: CONTA },
      'email.proposta.falhou',
    )
  })

  it('CA-17 · registra proposta.criada sem conta e sem ids', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.propor(OFERTA, AGORA)

    // Assert
    expect(registro.registrarSemConta).toHaveBeenCalledWith('proposta.criada')
    expect(registro.registrar).not.toHaveBeenCalled()
  })
})

describe('ConexoesService.expirarPropostas', () => {
  it('CA-17 · registra proposta.expirada sem conta e sem ids', async () => {
    // Arrange
    const { service, prisma, registro } = montar()
    prisma.proposta.findMany.mockResolvedValue([
      {
        id: PROPOSTA,
        ofertaId: OFERTA,
        necessidadeId: NECESSIDADE,
        oferta: { validade: new Date('2026-12-11T00:00:00Z') },
      },
    ])

    // Act
    await service.expirarPropostas(AGORA)

    // Assert
    expect(registro.registrarSemConta).toHaveBeenCalledWith('proposta.expirada')
  })

  it('CA-13 · a proposta já respondida no meio do caminho não é expirada', async () => {
    // Arrange
    const { service, prisma, tx, registro } = montar()
    prisma.proposta.findMany.mockResolvedValue([
      {
        id: PROPOSTA,
        ofertaId: OFERTA,
        necessidadeId: NECESSIDADE,
        oferta: { validade: new Date('2026-12-11T00:00:00Z') },
      },
    ])
    tx.proposta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    await service.expirarPropostas(AGORA)

    // Assert
    expect(tx.oferta.updateMany).not.toHaveBeenCalled()
    expect(registro.registrarSemConta).not.toHaveBeenCalled()
  })
})

describe('ConexoesService.lembrar', () => {
  function pendente() {
    return {
      id: PROPOSTA,
      criadaEm: new Date('2026-12-10T13:00:00Z'),
      prazo: new Date('2026-12-10T15:30:00Z'),
      oferta: { produto: 'Pão francês', categoria: 'alimentos', _count: { itens: 1 } },
      necessidade: {
        instituicao: { contaId: CONTA, conta: { email: 'contato@associacao-exemplo.org.br' } },
      },
    }
  }

  it('CA-17 · registra proposta.lembrete sem conta e sem ids', async () => {
    // Arrange
    const { service, prisma, registro } = montar()
    prisma.proposta.findMany.mockResolvedValue([pendente()])

    // Act
    await service.lembrar(AGORA)

    // Assert
    expect(registro.registrarSemConta).toHaveBeenCalledWith('proposta.lembrete')
  })

  it('CA-11 · com o e-mail do lembrete falhando, o log leva só o id da conta', async () => {
    // Arrange
    const { service, prisma, email, logger } = montar()
    prisma.proposta.findMany.mockResolvedValue([pendente()])
    email.enviar.mockRejectedValue(new Error('fora do ar'))

    // Act
    await service.lembrar(AGORA)

    // Assert
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.lembrete.falhou', contaId: CONTA },
      'email.lembrete.falhou',
    )
  })

  it('CA-12 · se outra rodada já mandou o lembrete, não manda de novo', async () => {
    // Arrange
    const { service, prisma, email } = montar()
    prisma.proposta.findMany.mockResolvedValue([pendente()])
    prisma.proposta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    await service.lembrar(AGORA)

    // Assert
    expect(email.enviar).not.toHaveBeenCalled()
  })
})

describe('dataEHora', () => {
  it('CA-10 · formata dd/mm/aaaa HH:MM no horário de Fortaleza', () => {
    // Act
    const texto = dataEHora(new Date('2026-12-10T02:05:00Z'))

    // Assert
    expect(texto).toBe('09/12/2026 23:05')
  })
})
