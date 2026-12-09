import { ConflictException, NotFoundException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { CadastrosService } from './cadastros.service.js'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const ADMIN: Sessao = { contaId: '0f1e2d3c-4b5a-4968-8776-655443322110', perfil: 'admin' }
const MOTIVO = 'CNPJ não pertence a um estabelecimento comercial'

function contaPendente(consulta: 'feita' | 'pendente' = 'feita') {
  return {
    id: ID,
    email: 'contato@padaria-exemplo.com.br',
    situacao: 'pendente',
    criadaEm: new Date('2026-12-08T12:00:00.000Z'),
    doador: {
      razaoSocial: 'PADARIA EXEMPLO LTDA',
      cnpj: '11222333000181',
      endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
      cep: '60000000',
      responsavel: 'Maria Exemplo',
      consulta,
      situacaoCadastral: consulta === 'feita' ? 'ATIVA' : null,
      codigoNaturezaJuridica: consulta === 'feita' ? '2062' : null,
      consultadoEm: consulta === 'feita' ? new Date('2026-12-08T12:00:01.000Z') : null,
      proximaTentativa: consulta === 'pendente' ? new Date('2026-12-08T12:30:00.000Z') : null,
    },
    instituicao: null,
  }
}

function montar(conta: ReturnType<typeof contaPendente> | null = contaPendente()) {
  const prisma = {
    conta: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(conta),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const email = { enviar: vi.fn().mockResolvedValue(undefined) }
  const registro = { registrar: vi.fn() }
  const logger = { error: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue('https://elos.exemplo') }
  const service = new CadastrosService(
    prisma as unknown as PrismaService,
    email as unknown as EnvioDeEmail,
    registro as unknown as RegistroDeAcoes,
    config as unknown as ConfigService,
    logger as unknown as PinoLogger,
  )
  return { service, prisma, email, registro, logger }
}

describe('CadastrosService.fila', () => {
  it('CA-1 · busca os pendentes de doador do mais antigo para o mais novo', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.fila()

    // Assert
    expect(prisma.conta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { criadaEm: 'asc' } }),
    )
  })

  it('CA-1 · devolve razão social, CNPJ, data do envio e situação da consulta', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findMany.mockResolvedValue([contaPendente('pendente')])

    // Act
    const fila = await service.fila()

    // Assert
    expect(fila).toEqual([
      {
        id: ID,
        razaoSocial: 'PADARIA EXEMPLO LTDA',
        cnpj: '11222333000181',
        enviadoEm: '2026-12-08T12:00:00.000Z',
        consulta: 'pendente',
        tipo: 'doador',
        frente: null,
      },
    ])
  })

  it('CA-2 · deixa de fora os cadastros com o e-mail não confirmado', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.fila()

    // Assert
    expect(prisma.conta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ emailConfirmadoEm: { not: null } }),
      }),
    )
  })

  it('CA-3 · busca só contas na situação pendente', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.fila()

    // Assert
    expect(prisma.conta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          situacao: 'pendente',
          OR: [
            { perfil: 'empresa', doador: { isNot: null } },
            { perfil: 'instituicao', instituicao: { isNot: null } },
          ],
        }),
      }),
    )
  })
})

describe('CadastrosService.detalhe', () => {
  it('CA-5 · devolve os dados do cadastro para a conferência', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const detalhe = await service.detalhe(ID)

    // Assert
    expect(detalhe).toEqual({
      id: ID,
      razaoSocial: 'PADARIA EXEMPLO LTDA',
      cnpj: '11222333000181',
      enviadoEm: '2026-12-08T12:00:00.000Z',
      consulta: 'feita',
      endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
      cep: '60000000',
      responsavel: 'Maria Exemplo',
      email: 'contato@padaria-exemplo.com.br',
      situacaoCadastral: 'ATIVA',
      codigoNaturezaJuridica: '2062',
      consultadoEm: '2026-12-08T12:00:01.000Z',
      proximaTentativa: null,
      tipo: 'doador',
      frente: null,
      responsavelTecnico: null,
      registroNoConselho: null,
    })
  })

  it('CA-9 · devolve a próxima tentativa da consulta pendente', async () => {
    // Arrange
    const { service } = montar(contaPendente('pendente'))

    // Act
    const detalhe = await service.detalhe(ID)

    // Assert
    expect(detalhe.proximaTentativa).toBe('2026-12-08T12:30:00.000Z')
  })

  it('CA-17 · responde 404 para id que não é de cadastro de doador', async () => {
    // Arrange
    const { service } = montar(null)

    // Act
    const erro = await service.detalhe(ID).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(NotFoundException)
    expect((erro as NotFoundException).message).toBe('Cadastro não encontrado.')
  })

  it('cadastro fora da fila, com o e-mail não confirmado, também não abre pelo id', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.detalhe(ID)

    // Assert
    expect(prisma.conta.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ emailConfirmadoEm: { not: null } }),
      }),
    )
  })

  it('CA-17 · responde 404 para id fora do formato, sem consultar o banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const erro = await service.detalhe('nao-e-um-id').catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(NotFoundException)
    expect(prisma.conta.findFirst).not.toHaveBeenCalled()
  })
})

describe('CadastrosService.aprovar', () => {
  it('CA-6 · grava a aprovação com o admin e a hora, só se o cadastro ainda está pendente', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.aprovar(ID, ADMIN)

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith({
      where: {
        id: ID,
        situacao: 'pendente',
        OR: [
          { doador: { is: { consulta: 'feita' } } },
          { instituicao: { is: { consulta: 'feita' } } },
        ],
      },
      data: { situacao: 'aprovada', decididaPor: ADMIN.contaId, decididaEm: expect.any(Date) },
    })
  })

  it('CA-7 · envia o e-mail de aprovação com o endereço do /entrar', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.aprovar(ID, ADMIN)

    // Assert
    expect(email.enviar).toHaveBeenCalledWith({
      para: 'contato@padaria-exemplo.com.br',
      assunto: 'Seu cadastro no Elos foi aprovado',
      texto: expect.stringContaining(
        'Seu cadastro foi aprovado. Entre com o seu e-mail de acesso em https://elos.exemplo/entrar.',
      ) as string,
    })
  })

  it('CA-9 · recusa aprovar com a consulta do CNPJ pendente e não grava nada', async () => {
    // Arrange
    const { service, prisma } = montar(contaPendente('pendente'))

    // Act
    const erro = await service.aprovar(ID, ADMIN).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ConflictException)
    expect((erro as ConflictException).message).toBe(
      'A consulta do CNPJ ainda não foi feita. Aprove depois dela.',
    )
    expect(prisma.conta.updateMany).not.toHaveBeenCalled()
  })

  it('CA-14 · registra cadastro.aprovado com o id e o perfil do admin', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.aprovar(ID, ADMIN)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'cadastro.aprovado',
      contaId: ADMIN.contaId,
      perfil: 'admin',
    })
  })

  it('CA-16 · com o cadastro já decidido, responde 409 sem gravar nem enviar e-mail', async () => {
    // Arrange
    const { service, prisma, email } = montar({ ...contaPendente(), situacao: 'recusada' })

    // Act
    const erro = await service.aprovar(ID, ADMIN).catch((e: unknown) => e)

    // Assert
    expect((erro as ConflictException).message).toBe('Este cadastro já foi analisado.')
    expect(prisma.conta.updateMany).not.toHaveBeenCalled()
    expect(email.enviar).not.toHaveBeenCalled()
  })

  it('CA-16 · quando outro admin decide entre a leitura e a gravação, responde 409 sem e-mail', async () => {
    // Arrange
    const { service, prisma, email } = montar()
    prisma.conta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const erro = await service.aprovar(ID, ADMIN).catch((e: unknown) => e)

    // Assert
    expect((erro as ConflictException).message).toBe('Este cadastro já foi analisado.')
    expect(email.enviar).not.toHaveBeenCalled()
  })

  it('CA-18 · com o e-mail falhando, a aprovação continua e o log leva só o id da conta', async () => {
    // Arrange
    const { service, email, logger } = montar()
    email.enviar.mockRejectedValue(new Error('fora do ar'))

    // Act
    await service.aprovar(ID, ADMIN)

    // Assert
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.aprovacao.falhou', contaId: ID },
      'email.aprovacao.falhou',
    )
  })
})

describe('CadastrosService.recusar', () => {
  it('CA-10 · grava a recusa com o motivo, o admin e a hora, só se ainda está pendente', async () => {
    // Arrange
    const { service, prisma } = montar(contaPendente('pendente'))

    // Act
    await service.recusar(ID, MOTIVO, ADMIN)

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith({
      where: { id: ID, situacao: 'pendente' },
      data: {
        situacao: 'recusada',
        motivoDaRecusa: MOTIVO,
        decididaPor: ADMIN.contaId,
        decididaEm: expect.any(Date),
      },
    })
  })

  it('CA-12 · envia o e-mail da recusa com o motivo', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.recusar(ID, MOTIVO, ADMIN)

    // Assert
    expect(email.enviar).toHaveBeenCalledWith({
      para: 'contato@padaria-exemplo.com.br',
      assunto: 'Seu cadastro no Elos não foi aprovado',
      texto: expect.stringContaining(`Seu cadastro não foi aprovado. Motivo: ${MOTIVO}`) as string,
    })
  })

  it('CA-14 · registra cadastro.recusado sem o motivo no log', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.recusar(ID, MOTIVO, ADMIN)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'cadastro.recusado',
      contaId: ADMIN.contaId,
      perfil: 'admin',
    })
  })

  it('CA-16 · com o cadastro já decidido, responde 409 sem gravar', async () => {
    // Arrange
    const { service, prisma } = montar({ ...contaPendente(), situacao: 'aprovada' })

    // Act
    const erro = await service.recusar(ID, MOTIVO, ADMIN).catch((e: unknown) => e)

    // Assert
    expect((erro as ConflictException).message).toBe('Este cadastro já foi analisado.')
    expect(prisma.conta.updateMany).not.toHaveBeenCalled()
  })

  it('CA-18 · com o e-mail falhando, a recusa continua e o log leva só o id da conta', async () => {
    // Arrange
    const { service, email, logger } = montar()
    email.enviar.mockRejectedValue(new Error('fora do ar'))

    // Act
    await service.recusar(ID, MOTIVO, ADMIN)

    // Assert
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.recusa.falhou', contaId: ID },
      'email.recusa.falhou',
    )
  })
})
