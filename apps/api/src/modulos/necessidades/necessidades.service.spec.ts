import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import type { NovaNecessidade } from '@elos/contratos'

import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { NecessidadesService } from './necessidades.service.js'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const SESSAO: Sessao = { contaId: '0f1e2d3c-4b5a-4968-8776-655443322110', perfil: 'instituicao' }

const ARROZ: NovaNecessidade = {
  descricao: 'Arroz',
  categoria: 'alimentos',
  quantidade: 60,
  unidade: 'pacotes',
  prioridade: 'alta',
}

function gravada(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    descricao: 'Arroz',
    categoria: 'alimentos',
    quantidade: 60,
    atendido: 0,
    unidade: 'pacotes',
    prioridade: 'alta',
    dataLimite: null,
    situacao: 'aberta',
    criadaEm: new Date('2026-12-08T12:00:00.000Z'),
    encerradaEm: null,
    motivoDoEncerramento: null,
    ...dados,
  }
}

function montar(frente = 'alimentacao') {
  const prisma = {
    instituicao: {
      findUnique: vi.fn().mockResolvedValue({ id: 'instituicao-1', frente }),
    },
    necessidade: {
      create: vi.fn().mockResolvedValue(gravada()),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(gravada()),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
  const service = new NecessidadesService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
  )
  return { service, prisma, registro }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('NecessidadesService.registrar', () => {
  it('CA-1 · grava a necessidade aberta da instituição da sessão e a devolve com 0 atendido', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const necessidade = await service.registrar(ARROZ, SESSAO)

    // Assert
    expect(prisma.necessidade.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          instituicaoId: 'instituicao-1',
          descricao: 'Arroz',
          categoria: 'alimentos',
          quantidade: 60,
          unidade: 'pacotes',
          prioridade: 'alta',
          dataLimite: null,
        },
      }),
    )
    expect(necessidade).toMatchObject({ situacao: 'aberta', atendido: 0, dataLimite: null })
  })

  it('CA-3 · recusa a categoria que a frente não aceita', async () => {
    // Arrange
    const { service, prisma } = montar('alimentacao')

    // Act
    const registro = service.registrar({ ...ARROZ, categoria: 'higiene' }, SESSAO)

    // Assert
    await expect(registro).rejects.toThrow(
      new UnprocessableEntityException('Esta categoria não é aceita pela frente da instituição.'),
    )
    expect(prisma.necessidade.create).not.toHaveBeenCalled()
  })

  it('CA-4 · recusa medicamentos, mesmo na frente de saúde', async () => {
    // Arrange
    const { service, prisma } = montar('saude')

    // Act
    const registro = service.registrar({ ...ARROZ, categoria: 'medicamentos' }, SESSAO)

    // Assert
    await expect(registro).rejects.toThrow(
      new UnprocessableEntityException('Esta categoria ainda não está aberta.'),
    )
    expect(prisma.necessidade.create).not.toHaveBeenCalled()
  })

  it('CA-3 · lê a frente de assistência social no formato do banco', async () => {
    // Arrange
    const { service, prisma } = montar('assistencia_social')

    // Act
    await service.registrar({ ...ARROZ, categoria: 'limpeza' }, SESSAO)

    // Assert
    expect(prisma.necessidade.create).toHaveBeenCalled()
  })

  it('CA-7 · grava a data-limite como a meia-noite UTC do dia', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T15:00:00Z') })
    const { service, prisma } = montar()

    // Act
    await service.registrar({ ...ARROZ, dataLimite: '2026-12-10' }, SESSAO)

    // Assert
    expect(prisma.necessidade.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ dataLimite: new Date('2026-12-10T00:00:00Z') }) as unknown,
      }),
    )
  })

  it('CA-8 · recusa a data-limite anterior a hoje em Fortaleza', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T15:00:00Z') })
    const { service, prisma } = montar()

    // Act
    const registro = service.registrar({ ...ARROZ, dataLimite: '2026-12-07' }, SESSAO)

    // Assert
    await expect(registro).rejects.toThrow(
      new BadRequestException('Escolha hoje ou uma data futura.'),
    )
    expect(prisma.necessidade.create).not.toHaveBeenCalled()
  })

  it('CA-20 · sem cadastro de instituição na conta, responde 403', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.instituicao.findUnique.mockResolvedValue(null)

    // Act
    const registro = service.registrar(ARROZ, SESSAO)

    // Assert
    await expect(registro).rejects.toThrow(ForbiddenException)
  })

  it('CA-21 · registra necessidade.registrada só com o id e o perfil da conta', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.registrar(ARROZ, SESSAO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'necessidade.registrada',
      contaId: SESSAO.contaId,
      perfil: 'instituicao',
    })
  })
})

describe('NecessidadesService.frente', () => {
  it('CA-2 · devolve a frente da instituição da sessão no formato do contrato', async () => {
    // Arrange
    const { service } = montar('assistencia_social')

    // Act
    const resposta = await service.frente(SESSAO)

    // Assert
    expect(resposta).toEqual({ frente: 'assistencia-social' })
  })
})

describe('NecessidadesService.listar', () => {
  it('CA-11 · busca só as da instituição da sessão na situação pedida, as mais novas primeiro', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.listar('em-andamento', SESSAO)

    // Assert
    expect(prisma.necessidade.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { instituicao: { contaId: SESSAO.contaId }, situacao: 'em_andamento' },
        orderBy: { criadaEm: 'desc' },
      }),
    )
  })

  it('CA-14 · devolve o motivo e a data do encerramento no formato do contrato', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findMany.mockResolvedValue([
      gravada({
        situacao: 'encerrada',
        dataLimite: new Date('2026-12-10T00:00:00Z'),
        encerradaEm: new Date('2026-12-11T03:05:00Z'),
        motivoDoEncerramento: 'data_limite',
      }),
    ])

    // Act
    const [necessidade] = await service.listar('encerrada', SESSAO)

    // Assert
    expect(necessidade).toMatchObject({
      situacao: 'encerrada',
      dataLimite: '2026-12-10',
      encerradaEm: '2026-12-11T03:05:00.000Z',
      motivoDoEncerramento: 'data-limite',
    })
  })
})

describe('NecessidadesService.editar', () => {
  it('CA-15 · grava a nova quantidade só se ainda está aberta e devolve a necessidade', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findFirst
      .mockResolvedValueOnce(gravada())
      .mockResolvedValueOnce(gravada({ quantidade: 80 }))

    // Act
    const necessidade = await service.editar(ID, { ...ARROZ, quantidade: 80 }, SESSAO)

    // Assert
    expect(prisma.necessidade.updateMany).toHaveBeenCalledWith({
      where: { id: ID, situacao: 'aberta', atendido: { lte: 80 } },
      data: expect.objectContaining({ quantidade: 80 }) as unknown,
    })
    expect(necessidade.quantidade).toBe(80)
  })

  it('CA-16 · recusa a quantidade menor que o já atendido', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findFirst.mockResolvedValue(gravada({ atendido: 40 }))

    // Act
    const edicao = service.editar(ID, { ...ARROZ, quantidade: 30 }, SESSAO)

    // Assert
    await expect(edicao).rejects.toThrow(
      new BadRequestException('A quantidade não pode ser menor que o já atendido (40 pacotes).'),
    )
    expect(prisma.necessidade.updateMany).not.toHaveBeenCalled()
  })

  it('CA-18 · recusa editar a necessidade em andamento', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findFirst.mockResolvedValue(gravada({ situacao: 'em_andamento' }))

    // Act
    const edicao = service.editar(ID, ARROZ, SESSAO)

    // Assert
    await expect(edicao).rejects.toThrow(
      new ConflictException('Só necessidades abertas podem ser alteradas.'),
    )
  })

  it('CA-18 · quando a necessidade sai de aberta entre a leitura e a gravação, responde 409', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findFirst
      .mockResolvedValueOnce(gravada())
      .mockResolvedValueOnce(gravada({ situacao: 'em_andamento' }))
    prisma.necessidade.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const edicao = service.editar(ID, ARROZ, SESSAO)

    // Assert
    await expect(edicao).rejects.toThrow(ConflictException)
  })

  it('CA-16 · quando o atendido passa da nova quantidade entre a leitura e a gravação, responde 400', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findFirst
      .mockResolvedValueOnce(gravada())
      .mockResolvedValueOnce(gravada({ atendido: 70 }))
    prisma.necessidade.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const edicao = service.editar(ID, ARROZ, SESSAO)

    // Assert
    await expect(edicao).rejects.toThrow(
      new BadRequestException('A quantidade não pode ser menor que o já atendido (70 pacotes).'),
    )
  })

  it('CA-19 · a necessidade de outra instituição responde 404', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.findFirst.mockResolvedValue(null)

    // Act
    const edicao = service.editar(ID, ARROZ, SESSAO)

    // Assert
    await expect(edicao).rejects.toThrow(new NotFoundException('Necessidade não encontrada.'))
  })

  it('CA-21 · registra necessidade.editada', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.editar(ID, ARROZ, SESSAO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'necessidade.editada',
      contaId: SESSAO.contaId,
      perfil: 'instituicao',
    })
  })
})

describe('NecessidadesService.buscar', () => {
  it('CA-19 · id fora do formato responde 404 sem consultar o banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const busca = service.buscar('nao-e-uuid', SESSAO)

    // Assert
    await expect(busca).rejects.toThrow(NotFoundException)
    expect(prisma.necessidade.findFirst).not.toHaveBeenCalled()
  })
})

describe('NecessidadesService.encerrar', () => {
  it('CA-17 · encerra pela instituição só se ainda está aberta', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.encerrar(ID, SESSAO)

    // Assert
    expect(prisma.necessidade.updateMany).toHaveBeenCalledWith({
      where: { id: ID, instituicao: { contaId: SESSAO.contaId }, situacao: 'aberta' },
      data: {
        situacao: 'encerrada',
        encerradaEm: expect.any(Date),
        motivoDoEncerramento: 'instituicao',
      },
    })
  })

  it('CA-18 · a necessidade que não está aberta responde 409', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const encerramento = service.encerrar(ID, SESSAO)

    // Assert
    await expect(encerramento).rejects.toThrow(
      new ConflictException('Só necessidades abertas podem ser alteradas.'),
    )
  })

  it('CA-19 · a necessidade de outra instituição responde 404', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.necessidade.updateMany.mockResolvedValue({ count: 0 })
    prisma.necessidade.findFirst.mockResolvedValue(null)

    // Act
    const encerramento = service.encerrar(ID, SESSAO)

    // Assert
    await expect(encerramento).rejects.toThrow(new NotFoundException('Necessidade não encontrada.'))
  })

  it('CA-21 · registra necessidade.encerrada', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.encerrar(ID, SESSAO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'necessidade.encerrada',
      contaId: SESSAO.contaId,
      perfil: 'instituicao',
    })
  })
})

describe('NecessidadesService.encerrarVencidas', () => {
  it('CA-9 · às 00:00 de 11/12 em Fortaleza, encerra as abertas com data-limite antes de 11/12', async () => {
    // Arrange
    const { service, prisma } = montar()
    const agora = new Date('2026-12-11T03:00:00Z')

    // Act
    await service.encerrarVencidas(agora)

    // Assert
    expect(prisma.necessidade.updateMany).toHaveBeenCalledWith({
      where: { situacao: 'aberta', dataLimite: { lt: new Date('2026-12-11T00:00:00Z') } },
      data: { situacao: 'encerrada', encerradaEm: agora, motivoDoEncerramento: 'data_limite' },
    })
  })

  it('CA-9 · às 23:59 de 10/12 em Fortaleza, a data-limite de 10/12 ainda vale', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.encerrarVencidas(new Date('2026-12-11T02:59:00Z'))

    // Assert
    expect(prisma.necessidade.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { situacao: 'aberta', dataLimite: { lt: new Date('2026-12-10T00:00:00Z') } },
      }),
    )
  })

  it('CA-10 · só encerra as abertas: a em andamento segue', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.encerrarVencidas(new Date('2026-12-11T03:00:00Z'))

    // Assert
    expect(prisma.necessidade.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ situacao: 'aberta' }) as unknown,
      }),
    )
  })
})
