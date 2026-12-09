import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { Prisma } from '../../generated/prisma/client.js'
import { AdminsService } from './admins.service.js'

const EU = '0f1e2d3c-4b5a-4968-8776-655443322110'
const OUTRO = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const NOVA = '9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a'
const SESSAO: Sessao = { contaId: EU, perfil: 'admin' }
const EMAIL = 'nova.admin@exemplo.org'
const ACEITE = { token: 'token-do-link', senha: 'senha-nova-do-admin' }

function montar(
  dados: {
    ator?: 'aprovada' | 'desativada'
    alvo?: { situacao: string } | null
    desativou?: number
    usou?: number
    criarConta?: () => Promise<unknown>
    falharEmail?: boolean
  } = {},
) {
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    conviteDeAdmin: {
      updateMany: vi.fn().mockResolvedValue({ count: dados.usou ?? 1 }),
      create: vi.fn().mockResolvedValue({ id: NOVA }),
    },
    conta: {
      findUnique: vi.fn().mockResolvedValue({ situacao: dados.ator ?? 'aprovada' }),
      create: vi.fn(dados.criarConta ?? (() => Promise.resolve({ id: NOVA }))),
      updateMany: vi.fn().mockResolvedValue({ count: dados.desativou ?? 1 }),
    },
    tokenDeRenovacao: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  }
  const prisma = {
    $transaction: vi.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    conta: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi
        .fn()
        .mockResolvedValue(dados.alvo === undefined ? { situacao: 'aprovada' } : dados.alvo),
    },
    conviteDeAdmin: {
      findUnique: vi.fn().mockResolvedValue({
        id: NOVA,
        email: EMAIL,
        expiraEm: new Date(Date.now() + 60_000),
        usadoEm: null,
        substituidoEm: null,
      }),
    },
  }
  const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
  const email = {
    enviar: dados.falharEmail
      ? vi.fn().mockRejectedValue(new Error('provedor fora do ar'))
      : vi.fn().mockResolvedValue(undefined),
  }
  const config = { get: vi.fn().mockReturnValue('https://elos.exemplo') }
  const logger = { setContext: vi.fn(), error: vi.fn() }
  const service = new AdminsService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
    email as unknown as EnvioDeEmail,
    config as unknown as ConfigService,
    logger as unknown as PinoLogger,
  )
  return { service, registro, logger, tx }
}

describe('AdminsService · convidar', () => {
  it('CA-17 · registra admin.convidado com a conta de quem convidou, sem o e-mail', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.convidar(EMAIL, SESSAO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'admin.convidado',
      contaId: EU,
      perfil: 'admin',
    })
    expect(JSON.stringify(registro.registrar.mock.calls)).not.toContain(EMAIL)
  })

  it('CA-2 · a falha no envio não desfaz o convite, e o log não leva o e-mail', async () => {
    // Arrange
    const { service, logger } = montar({ falharEmail: true })

    // Act
    const convite = await service.convidar(EMAIL, SESSAO)

    // Assert
    expect(convite).toMatchObject({ email: EMAIL, situacao: 'convite-pendente' })
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.convite.falhou', contaId: EU },
      'email.convite.falhou',
    )
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(EMAIL)
  })

  it('CA-11 · o admin desativado, com o acesso ainda válido, recebe 403', async () => {
    // Arrange
    const { service } = montar({ ator: 'desativada' })

    // Act
    const tentativa = service.convidar(EMAIL, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ForbiddenException)
  })
})

describe('AdminsService · aceitar o convite', () => {
  it('CA-17 · registra admin.convite-aceito com a conta criada, sem a senha nem o token', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.aceitarConvite(ACEITE)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'admin.convite-aceito',
      contaId: NOVA,
      perfil: 'admin',
    })
    const registrado = JSON.stringify(registro.registrar.mock.calls)
    expect(registrado).not.toContain(ACEITE.senha)
    expect(registrado).not.toContain(ACEITE.token)
  })

  it('CA-7 · o outro aceite com o mesmo link, ao mesmo tempo, recebe 400', async () => {
    // Arrange
    const { service, registro } = montar({ usou: 0 })

    // Act
    const tentativa = service.aceitarConvite(ACEITE)

    // Assert
    await expect(tentativa).rejects.toThrow(BadRequestException)
    expect(registro.registrar).not.toHaveBeenCalled()
  })

  it('CA-3 · o cadastro com o mesmo e-mail no meio do aceite vira 409, e não 500', async () => {
    // Arrange
    const duplicado = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: 'teste',
    })
    const { service } = montar({ criarConta: () => Promise.reject(duplicado) })

    // Act
    const tentativa = service.aceitarConvite(ACEITE)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
  })
})

describe('AdminsService · desativar', () => {
  it('CA-17 · registra admin.desativado com a conta de quem desativou', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.desativar(OUTRO, SESSAO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'admin.desativado',
      contaId: EU,
      perfil: 'admin',
    })
  })

  it('CA-11 · os convites pendentes de quem foi desativado deixam de valer', async () => {
    // Arrange
    const { service, tx } = montar()

    // Act
    await service.desativar(OUTRO, SESSAO)

    // Assert
    expect(tx.conviteDeAdmin.updateMany).toHaveBeenCalledWith({
      where: { convidadoPor: OUTRO, usadoEm: null, substituidoEm: null },
      data: { substituidoEm: expect.any(Date) as Date },
    })
  })

  it('CA-11 · o admin desativado, com o acesso ainda válido, recebe 403', async () => {
    // Arrange
    const { service, registro } = montar({ ator: 'desativada' })

    // Act
    const tentativa = service.desativar(OUTRO, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ForbiddenException)
    expect(registro.registrar).not.toHaveBeenCalled()
  })

  it('CA-14 · a própria conta recebe 409', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const tentativa = service.desativar(EU, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
  })

  it('CA-15 · o já desativado recebe 409', async () => {
    // Arrange
    const { service } = montar({ alvo: { situacao: 'desativada' } })

    // Act
    const tentativa = service.desativar(OUTRO, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
  })

  it('CA-15 · desativado por outro admin ao mesmo tempo recebe 409', async () => {
    // Arrange
    const { service, registro } = montar({ desativou: 0 })

    // Act
    const tentativa = service.desativar(OUTRO, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
    expect(registro.registrar).not.toHaveBeenCalled()
  })

  it.each([
    ['fora do formato', 'nao-e-um-id', { situacao: 'aprovada' }],
    ['que não é de admin ou não existe', OUTRO, null],
  ])('CA-15 · o id %s recebe 404', async (_caso, id, alvo) => {
    // Arrange
    const { service } = montar({ alvo })

    // Act
    const tentativa = service.desativar(id, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(NotFoundException)
  })
})
