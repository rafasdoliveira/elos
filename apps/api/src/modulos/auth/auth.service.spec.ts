import { createHash } from 'node:crypto'

import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { MENSAGEM_DE_EMAIL_NAO_CONFIRMADO } from '@elos/contratos'
import { argon2id, hash, verify } from 'argon2'
import type { PinoLogger } from 'nestjs-pino'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { AuthService } from './auth.service.js'

const AGORA = new Date('2026-12-08T15:00:00.000Z')
const UMA_HORA_MS = 60 * 60 * 1000
const SENHA = 'senha-bem-longa'
const jwt = new JwtService({ secret: 'segredo-dos-testes' })

function sha256(valor: string): string {
  return createHash('sha256').update(valor).digest('hex')
}

let senhaHash: string

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
})

function contaAprovada(dados: Record<string, unknown> = {}) {
  return {
    id: 'conta-1',
    email: 'maria@exemplo.com',
    senhaHash,
    perfil: 'empresa',
    situacao: 'aprovada',
    motivoDaRecusa: null,
    emailConfirmadoEm: new Date('2026-12-01T10:00:00.000Z'),
    ...dados,
  }
}

function montar() {
  const prisma = {
    conta: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() },
    tokenDeRenovacao: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    tokenDeConfirmacao: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    tokenDeNovaSenha: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn((operacoes: Promise<unknown>[]) => Promise.all(operacoes)),
  }
  const email = { enviar: vi.fn().mockResolvedValue(undefined) }
  const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
  const logger = { error: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue('https://elos.exemplo.dev') }
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt,
    email as unknown as EnvioDeEmail,
    registro as unknown as RegistroDeAcoes,
    config as unknown as ConfigService,
    logger as unknown as PinoLogger,
  )
  return { service, prisma, email, registro }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(AGORA)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('AuthService.entrar', () => {
  it('CA-1 · abre a sessão com o JWT de 15 minutos e grava só o hash do token de renovação', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada())

    // Act
    const sessao = await service.entrar({ email: 'maria@exemplo.com', senha: SENHA })

    // Assert
    const conteudo = jwt.verify<{ sub: string; perfil: string; exp: number; iat: number }>(
      sessao.acesso,
    )
    expect(sessao.perfil).toBe('empresa')
    expect(conteudo).toMatchObject({ sub: 'conta-1', perfil: 'empresa' })
    expect(conteudo.exp - conteudo.iat).toBe(15 * 60)
    expect(prisma.tokenDeRenovacao.create).toHaveBeenCalledWith({
      data: {
        contaId: 'conta-1',
        hash: sha256(sessao.renovacao),
        expiraEm: new Date(AGORA.getTime() + 7 * 24 * UMA_HORA_MS),
      },
    })
  })

  it('CA-3 · recusa a senha errada com 401 e "E-mail ou senha incorretos."', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada())

    // Act
    const resultado = service.entrar({ email: 'maria@exemplo.com', senha: 'senha-errada-123' })

    // Assert
    await expect(resultado).rejects.toThrow(
      new UnauthorizedException('E-mail ou senha incorretos.'),
    )
    expect(prisma.tokenDeRenovacao.create).not.toHaveBeenCalled()
  })

  it('CA-3 · recusa o e-mail sem conta com a mesma mensagem da senha errada', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const resultado = service.entrar({ email: 'ninguem@exemplo.com', senha: SENHA })

    // Assert
    await expect(resultado).rejects.toThrow(
      new UnauthorizedException('E-mail ou senha incorretos.'),
    )
  })

  it('CA-4 · recusa com 403 a conta com o e-mail não confirmado', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada({ emailConfirmadoEm: null }))

    // Act
    const resultado = service.entrar({ email: 'maria@exemplo.com', senha: SENHA })

    // Assert
    await expect(resultado).rejects.toThrow(
      new ForbiddenException(MENSAGEM_DE_EMAIL_NAO_CONFIRMADO),
    )
  })

  it('CA-4 · não diz que o e-mail falta confirmar a quem errou a senha', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada({ emailConfirmadoEm: null }))

    // Act
    const resultado = service.entrar({ email: 'maria@exemplo.com', senha: 'senha-errada-123' })

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-5 · recusa com 403 o cadastro em análise', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada({ situacao: 'pendente' }))

    // Act
    const resultado = service.entrar({ email: 'maria@exemplo.com', senha: SENHA })

    // Assert
    await expect(resultado).rejects.toThrow(
      new ForbiddenException('Seu cadastro está em análise. Você recebe a resposta por e-mail.'),
    )
  })

  it('CA-6 · recusa com 403 o cadastro recusado, com o motivo', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue(
      contaAprovada({
        situacao: 'recusada',
        motivoDaRecusa: 'CNPJ baixada na Receita Federal',
      }),
    )

    // Act
    const resultado = service.entrar({ email: 'maria@exemplo.com', senha: SENHA })

    // Assert
    await expect(resultado).rejects.toThrow(
      new ForbiddenException(
        'Seu cadastro não foi aprovado. Motivo: CNPJ baixada na Receita Federal',
      ),
    )
  })

  it('CA-26 · registra a entrada com o id opaco e o perfil', async () => {
    // Arrange
    const { service, prisma, registro } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada())

    // Act
    await service.entrar({ email: 'maria@exemplo.com', senha: SENHA })

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'sessao.iniciada',
      contaId: 'conta-1',
      perfil: 'empresa',
    })
  })

  it('CA-26 · registra a tentativa com e-mail sem conta só com a ação', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.entrar({ email: 'ninguem@exemplo.com', senha: SENHA }).catch(() => undefined)

    // Assert
    expect(registro.registrarSemConta).toHaveBeenCalledWith('sessao.recusada')
  })
})

describe('AuthService.renovar', () => {
  function tokenGuardado(dados: Record<string, unknown> = {}) {
    return {
      id: 'token-1',
      contaId: 'conta-1',
      hash: sha256('token-atual'),
      expiraEm: new Date(AGORA.getTime() + UMA_HORA_MS),
      trocadoEm: null,
      revogadoEm: null,
      conta: { id: 'conta-1', perfil: 'empresa', situacao: 'aprovada' },
      ...dados,
    }
  }

  it('CA-11 · troca o token válido por um novo e marca o anterior como trocado', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeRenovacao.findUnique.mockResolvedValue(tokenGuardado())

    // Act
    const sessao = await service.renovar('token-atual')

    // Assert
    expect(prisma.tokenDeRenovacao.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { hash: sha256('token-atual') } }),
    )
    expect(prisma.tokenDeRenovacao.updateMany).toHaveBeenCalledWith({
      where: { id: 'token-1', trocadoEm: null, revogadoEm: null },
      data: { trocadoEm: AGORA },
    })
    expect(sessao.renovacao).not.toBe('token-atual')
    expect(prisma.tokenDeRenovacao.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ contaId: 'conta-1', hash: sha256(sessao.renovacao) }),
    })
  })

  it('CA-12 · revoga todos os tokens da conta quando um token já trocado é usado de novo', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeRenovacao.findUnique.mockResolvedValue(
      tokenGuardado({ trocadoEm: new Date(AGORA.getTime() - UMA_HORA_MS) }),
    )

    // Act
    const resultado = service.renovar('token-atual')

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
    expect(prisma.tokenDeRenovacao.updateMany).toHaveBeenCalledWith({
      where: { contaId: 'conta-1', revogadoEm: null },
      data: { revogadoEm: AGORA },
    })
    expect(prisma.tokenDeRenovacao.create).not.toHaveBeenCalled()
  })

  it('CA-12 · trata como reuso a troca que outra requisição fez ao mesmo tempo', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeRenovacao.findUnique.mockResolvedValue(tokenGuardado())
    prisma.tokenDeRenovacao.updateMany.mockResolvedValueOnce({ count: 0 })

    // Act
    const resultado = service.renovar('token-atual')

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
    expect(prisma.tokenDeRenovacao.updateMany).toHaveBeenLastCalledWith({
      where: { contaId: 'conta-1', revogadoEm: null },
      data: { revogadoEm: AGORA },
    })
  })

  it('CA-13 · recusa com 401 o token vencido', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeRenovacao.findUnique.mockResolvedValue(
      tokenGuardado({ expiraEm: new Date(AGORA.getTime() - 1) }),
    )

    // Act
    const resultado = service.renovar('token-atual')

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-13 · recusa com 401 o token revogado', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeRenovacao.findUnique.mockResolvedValue(tokenGuardado({ revogadoEm: AGORA }))

    // Act
    const resultado = service.renovar('token-atual')

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-13 · recusa com 401 a renovação sem cookie', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const resultado = service.renovar(undefined)

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })
})

describe('AuthService.sair', () => {
  it('CA-15 · revoga todos os tokens de renovação da conta e registra a saída', async () => {
    // Arrange
    const { service, prisma, registro } = montar()

    // Act
    await service.sair({ contaId: 'conta-1', perfil: 'empresa' })

    // Assert
    expect(prisma.tokenDeRenovacao.updateMany).toHaveBeenCalledWith({
      where: { contaId: 'conta-1', revogadoEm: null },
      data: { revogadoEm: AGORA },
    })
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'sessao.encerrada',
      contaId: 'conta-1',
      perfil: 'empresa',
    })
  })
})

describe('AuthService.confirmarEmail', () => {
  function tokenDeConfirmacao(dados: Record<string, unknown> = {}) {
    return {
      id: 'confirmacao-1',
      contaId: 'conta-1',
      expiraEm: new Date(AGORA.getTime() + UMA_HORA_MS),
      usadoEm: null,
      conta: { id: 'conta-1', perfil: 'empresa' },
      ...dados,
    }
  }

  it('CA-16 · grava a confirmação e marca o token como usado', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeConfirmacao.findUnique.mockResolvedValue(tokenDeConfirmacao())

    // Act
    await service.confirmarEmail('token-do-link')

    // Assert
    expect(prisma.tokenDeConfirmacao.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { hash: sha256('token-do-link') } }),
    )
    expect(prisma.tokenDeConfirmacao.updateMany).toHaveBeenCalledWith({
      where: { id: 'confirmacao-1', usadoEm: null },
      data: { usadoEm: AGORA },
    })
    expect(prisma.conta.update).toHaveBeenCalledWith({
      where: { id: 'conta-1' },
      data: { emailConfirmadoEm: AGORA },
    })
  })

  it.each([
    ['vencido', { expiraEm: new Date(AGORA.getTime() - 1) }],
    ['já usado', { usadoEm: new Date(AGORA.getTime() - UMA_HORA_MS) }],
  ])('CA-17 · recusa com 400 o link %s, sem mudar a conta', async (_caso, dados) => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeConfirmacao.findUnique.mockResolvedValue(tokenDeConfirmacao(dados))

    // Act
    const resultado = service.confirmarEmail('token-do-link')

    // Assert
    await expect(resultado).rejects.toThrow(
      new BadRequestException('Este link expirou ou já foi usado.'),
    )
    expect(prisma.conta.update).not.toHaveBeenCalled()
  })

  it('CA-17 · recusa com 400 o token desconhecido', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const resultado = service.confirmarEmail('token-inventado')

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(BadRequestException)
  })
})

describe('AuthService.reenviarConfirmacao', () => {
  it('CA-18 · invalida os links anteriores e envia um novo, válido por 24 horas', async () => {
    // Arrange
    const { service, prisma, email } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada({ emailConfirmadoEm: null }))

    // Act
    await service.reenviarConfirmacao('maria@exemplo.com')

    // Assert
    expect(prisma.tokenDeConfirmacao.updateMany).toHaveBeenCalledWith({
      where: { contaId: 'conta-1', usadoEm: null },
      data: { usadoEm: AGORA },
    })
    expect(prisma.tokenDeConfirmacao.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        contaId: 'conta-1',
        expiraEm: new Date(AGORA.getTime() + 24 * UMA_HORA_MS),
      }),
    })
    expect(email.enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        para: 'maria@exemplo.com',
        texto: expect.stringContaining('https://elos.exemplo.dev/confirmar-email?token='),
      }),
    )
  })

  it('CA-18 · não envia nada ao e-mail sem conta', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.reenviarConfirmacao('ninguem@exemplo.com')

    // Assert
    expect(email.enviar).not.toHaveBeenCalled()
  })

  it('CA-18 · não envia nada à conta com o e-mail já confirmado', async () => {
    // Arrange
    const { service, prisma, email } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada())

    // Act
    await service.reenviarConfirmacao('maria@exemplo.com')

    // Assert
    expect(email.enviar).not.toHaveBeenCalled()
  })
})

describe('AuthService.recuperarSenha', () => {
  it('CA-19 · envia o link de nova senha válido por 1 hora e guarda só o hash do token', async () => {
    // Arrange
    const { service, prisma, email } = montar()
    prisma.conta.findUnique.mockResolvedValue(contaAprovada())

    // Act
    await service.recuperarSenha('maria@exemplo.com')

    // Assert
    const texto: string = email.enviar.mock.calls[0]?.[0].texto
    const token = /nova-senha\?token=([\w-]+)/.exec(texto)?.[1] ?? ''
    expect(texto).toContain('https://elos.exemplo.dev/nova-senha?token=')
    expect(email.enviar.mock.calls[0]?.[0].sensivel).toBe(true)
    expect(prisma.tokenDeNovaSenha.create).toHaveBeenCalledWith({
      data: {
        contaId: 'conta-1',
        hash: sha256(token),
        expiraEm: new Date(AGORA.getTime() + UMA_HORA_MS),
      },
    })
  })

  it('CA-19 · não envia nada ao e-mail sem conta, sem dar erro', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    const resultado = service.recuperarSenha('ninguem@exemplo.com')

    // Assert
    await expect(resultado).resolves.toBeUndefined()
    expect(email.enviar).not.toHaveBeenCalled()
  })
})

describe('AuthService.definirNovaSenha', () => {
  function tokenDeNovaSenha(dados: Record<string, unknown> = {}) {
    return {
      id: 'nova-senha-1',
      contaId: 'conta-1',
      expiraEm: new Date(AGORA.getTime() + 30 * 60 * 1000),
      usadoEm: null,
      conta: { id: 'conta-1', perfil: 'empresa', emailConfirmadoEm: new Date('2026-12-01') },
      ...dados,
    }
  }

  it('CA-20 · grava o hash argon2id da senha nova, usa o token e revoga as sessões', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeNovaSenha.findUnique.mockResolvedValue(tokenDeNovaSenha())

    // Act
    await service.definirNovaSenha({ token: 'token-do-link', senha: 'outra-senha-longa' })

    // Assert
    const dados = prisma.conta.update.mock.calls[0]?.[0].data
    expect(dados.senhaHash).toMatch(/^\$argon2id\$/)
    expect(await verify(dados.senhaHash, 'outra-senha-longa')).toBe(true)
    expect(prisma.tokenDeNovaSenha.updateMany).toHaveBeenCalledWith({
      where: { id: 'nova-senha-1', usadoEm: null },
      data: { usadoEm: AGORA },
    })
    expect(prisma.tokenDeNovaSenha.updateMany).toHaveBeenCalledWith({
      where: { contaId: 'conta-1', usadoEm: null },
      data: { usadoEm: AGORA },
    })
    expect(prisma.tokenDeRenovacao.updateMany).toHaveBeenCalledWith({
      where: { contaId: 'conta-1', revogadoEm: null },
      data: { revogadoEm: AGORA },
    })
  })

  it.each([
    ['vencido', { expiraEm: new Date(AGORA.getTime() - 1) }],
    ['já usado', { usadoEm: new Date(AGORA.getTime() - 60 * 1000) }],
  ])('CA-21 · recusa com 400 o link %s, sem mudar a senha', async (_caso, dados) => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeNovaSenha.findUnique.mockResolvedValue(tokenDeNovaSenha(dados))

    // Act
    const resultado = service.definirNovaSenha({ token: 'token-do-link', senha: 'outra-senha' })

    // Assert
    await expect(resultado).rejects.toThrow(
      new BadRequestException('Este link expirou ou já foi usado. Peça um novo.'),
    )
    expect(prisma.conta.update).not.toHaveBeenCalled()
  })

  it('CA-21 · recusa com 400 o link que outra requisição usou ao mesmo tempo', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeNovaSenha.findUnique.mockResolvedValue(tokenDeNovaSenha())
    prisma.tokenDeNovaSenha.updateMany.mockResolvedValueOnce({ count: 0 })

    // Act
    const resultado = service.definirNovaSenha({ token: 'token-do-link', senha: 'outra-senha' })

    // Assert
    await expect(resultado).rejects.toThrow(
      new BadRequestException('Este link expirou ou já foi usado. Peça um novo.'),
    )
    expect(prisma.conta.update).not.toHaveBeenCalled()
  })

  it('CA-23 · confirma o e-mail da conta que ainda não o tinha confirmado', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.tokenDeNovaSenha.findUnique.mockResolvedValue(
      tokenDeNovaSenha({ conta: { id: 'conta-1', perfil: 'empresa', emailConfirmadoEm: null } }),
    )

    // Act
    await service.definirNovaSenha({ token: 'token-do-link', senha: 'outra-senha-longa' })

    // Assert
    expect(prisma.conta.update.mock.calls[0]?.[0].data.emailConfirmadoEm).toEqual(AGORA)
  })

  it('CA-26 · registra a troca de senha com o id opaco e o perfil', async () => {
    // Arrange
    const { service, prisma, registro } = montar()
    prisma.tokenDeNovaSenha.findUnique.mockResolvedValue(tokenDeNovaSenha())

    // Act
    await service.definirNovaSenha({ token: 'token-do-link', senha: 'outra-senha-longa' })

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'senha.trocada',
      contaId: 'conta-1',
      perfil: 'empresa',
    })
  })
})
