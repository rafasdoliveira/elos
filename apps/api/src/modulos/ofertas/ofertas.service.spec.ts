import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import type { NovaOferta } from '@elos/contratos'

import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { OfertasService } from './ofertas.service.js'

const DOADOR: Sessao = { contaId: '0f1e2d3c-4b5a-4968-8776-655443322110', perfil: 'empresa' }
const ID_DO_DOADOR = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
const ID_DA_OFERTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

function oferta(dados: Partial<NovaOferta> = {}): NovaOferta {
  return {
    produto: 'Pão francês',
    categoria: 'alimentos',
    validade: '2026-12-09',
    itens: [
      {
        quantidade: 10,
        pesoDaUnidade: 0.5,
        comprimento: 30,
        largura: 20,
        altura: 10,
        fragil: false,
        refrigerado: false,
      },
    ],
    ...dados,
  }
}

function montar() {
  const prisma = {
    doador: { findUnique: vi.fn().mockResolvedValue({ id: ID_DO_DOADOR }) },
    oferta: {
      create: vi
        .fn()
        .mockImplementation(({ data }: { data: { modo: string } }) =>
          Promise.resolve({ id: ID_DA_OFERTA, modo: data.modo }),
        ),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
  const service = new OfertasService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
  )
  return { service, prisma, registro }
}

describe('OfertasService.publicar', () => {
  beforeEach(() => {
    // 08/12/2026, 12:00 em Fortaleza
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T15:00:00Z') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('CA-1 · grava a oferta do doador da sessão, disponível, com o modo calculado', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.publicar(oferta(), DOADOR)

    // Assert
    expect(prisma.oferta.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          doadorId: ID_DO_DOADOR,
          produto: 'Pão francês',
          categoria: 'alimentos',
          validade: new Date('2026-12-09T00:00:00Z'),
          modo: 'moto',
          itens: { create: oferta().itens },
        }) as unknown,
      }),
    )
  })

  it('CA-7 · grava o modo retirada com um item refrigerado', async () => {
    // Arrange
    const { service } = montar()
    const refrigerada = oferta()
    refrigerada.itens[0]!.refrigerado = true

    // Act
    const resposta = await service.publicar(refrigerada, DOADOR)

    // Assert
    expect(resposta.modo).toBe('retirada')
  })

  it('CA-10 · recusa a validade de ontem em Fortaleza com a mensagem para quem usa', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const publicacao = service.publicar(oferta({ validade: '2026-12-07' }), DOADOR)

    // Assert
    await expect(publicacao).rejects.toThrow(
      new BadRequestException('A validade já passou. Ofertas vencidas não podem ser publicadas.'),
    )
    expect(prisma.oferta.create).not.toHaveBeenCalled()
  })

  it('CA-11 · aceita a validade de hoje em Fortaleza', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.publicar(oferta({ validade: '2026-12-08' }), DOADOR)

    // Assert
    expect(prisma.oferta.create).toHaveBeenCalled()
  })

  it('CA-13 · recusa medicamentos com 422 e não grava', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const publicacao = service.publicar(oferta({ categoria: 'medicamentos' }), DOADOR)

    // Assert
    await expect(publicacao).rejects.toThrow(
      new UnprocessableEntityException('Esta categoria ainda não está aberta.'),
    )
    expect(prisma.oferta.create).not.toHaveBeenCalled()
  })

  it('CA-17 · recusa a conta de doador sem cadastro de estabelecimento e não grava', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.doador.findUnique.mockResolvedValue(null)

    // Act
    const publicacao = service.publicar(oferta(), DOADOR)

    // Assert
    await expect(publicacao).rejects.toThrow(ForbiddenException)
    expect(prisma.oferta.create).not.toHaveBeenCalled()
  })

  it('CA-18 · registra oferta.publicada só com o id e o perfil da conta', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.publicar(oferta({ condicoes: 'Retirar até as 18h' }), DOADOR)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'oferta.publicada',
      contaId: DOADOR.contaId,
      perfil: 'empresa',
    })
  })

  it('CA-19 · devolve só o id opaco e o modo', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const resposta = await service.publicar(oferta(), DOADOR)

    // Assert
    expect(resposta).toEqual({ id: ID_DA_OFERTA, modo: 'moto' })
  })
})

describe('OfertasService.listar', () => {
  it('CA-1 · busca só as ofertas do doador da sessão, as mais novas primeiro', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.listar(DOADOR)

    // Assert
    expect(prisma.oferta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { doador: { contaId: DOADOR.contaId } },
        orderBy: { criadaEm: 'desc' },
      }),
    )
  })

  it('CA-5 · devolve a validade como data e o número de itens, sem as condições', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.oferta.findMany.mockResolvedValue([
      {
        id: ID_DA_OFERTA,
        produto: 'Pão francês',
        categoria: 'alimentos',
        validade: new Date('2026-12-09T00:00:00Z'),
        modo: 'moto',
        situacao: 'disponivel',
        _count: { itens: 3 },
        propostas: [],
      },
    ])

    // Act
    const ofertas = await service.listar(DOADOR)

    // Assert
    expect(ofertas).toEqual([
      {
        id: ID_DA_OFERTA,
        produto: 'Pão francês',
        categoria: 'alimentos',
        validade: '2026-12-09',
        itens: 3,
        modo: 'moto',
        situacao: 'disponivel',
      },
    ])
  })
})

describe('OfertasService.listar (SPEC-019)', () => {
  it('CA-13 · a oferta que vai por entrega traz o código da entrega e nada da instituição', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.oferta.findMany.mockResolvedValue([
      {
        id: ID_DA_OFERTA,
        produto: 'Pão francês',
        categoria: 'alimentos',
        validade: new Date('2026-12-09T00:00:00Z'),
        modo: 'moto',
        situacao: 'conectada',
        _count: { itens: 3 },
        propostas: [{ codigoDaEntrega: 'ENT-7K2M' }],
      },
    ])

    // Act
    const [oferta] = await service.listar(DOADOR)

    // Assert
    expect(oferta).toEqual({
      id: ID_DA_OFERTA,
      produto: 'Pão francês',
      categoria: 'alimentos',
      validade: '2026-12-09',
      itens: 3,
      modo: 'moto',
      situacao: 'conectada',
      codigoDaEntrega: 'ENT-7K2M',
    })
  })
})

describe('OfertasService.cancelar', () => {
  it('CA-6 · cancela só se a oferta é do doador e está disponível, com a data', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.cancelar(ID_DA_OFERTA, DOADOR)

    // Assert
    expect(prisma.oferta.updateMany).toHaveBeenCalledWith({
      where: { id: ID_DA_OFERTA, doador: { contaId: DOADOR.contaId }, situacao: 'disponivel' },
      data: { situacao: 'cancelada', canceladaEm: expect.any(Date) as Date },
    })
  })

  it('CA-8 · responde 409 quando a oferta do doador não está mais disponível', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.oferta.updateMany.mockResolvedValue({ count: 0 })
    prisma.oferta.findFirst.mockResolvedValue({ id: ID_DA_OFERTA })

    // Act
    const cancelamento = service.cancelar(ID_DA_OFERTA, DOADOR)

    // Assert
    await expect(cancelamento).rejects.toThrow(
      new ConflictException('Só ofertas aguardando conexão podem ser canceladas.'),
    )
  })

  it('CA-9 · responde 404 quando a oferta não é do doador', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.oferta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const cancelamento = service.cancelar(ID_DA_OFERTA, DOADOR)

    // Assert
    await expect(cancelamento).rejects.toThrow(new NotFoundException('Oferta não encontrada.'))
  })

  it('CA-9 · responde 404 com um id fora do formato, sem consultar o banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const cancelamento = service.cancelar('nao-e-um-id', DOADOR)

    // Assert
    await expect(cancelamento).rejects.toThrow(NotFoundException)
    expect(prisma.oferta.updateMany).not.toHaveBeenCalled()
  })

  it('CA-10 · registra oferta.cancelada só com o id e o perfil da conta', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.cancelar(ID_DA_OFERTA, DOADOR)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'oferta.cancelada',
      contaId: DOADOR.contaId,
      perfil: 'empresa',
    })
  })
})

describe('OfertasService.expirarVencidas', () => {
  it('CA-11 · expira as disponíveis com a validade antes de hoje em Fortaleza', async () => {
    // Arrange
    const { service, prisma } = montar()
    const agora = new Date('2026-12-11T03:30:00Z') // 11/12, 00:30 em Fortaleza

    // Act
    await service.expirarVencidas(agora)

    // Assert
    expect(prisma.oferta.updateMany).toHaveBeenCalledWith({
      where: { situacao: 'disponivel', validade: { lt: new Date('2026-12-11T00:00:00Z') } },
      data: { situacao: 'expirada', expiradaEm: agora },
    })
  })

  it('CA-11 · às 23:59 de Fortaleza, ainda não expira a validade do dia', async () => {
    // Arrange
    const { service, prisma } = montar()
    const agora = new Date('2026-12-11T02:59:00Z') // 10/12, 23:59 em Fortaleza

    // Act
    await service.expirarVencidas(agora)

    // Assert
    expect(prisma.oferta.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { situacao: 'disponivel', validade: { lt: new Date('2026-12-10T00:00:00Z') } },
      }),
    )
  })

  it('CA-11 · registra oferta.expirada, sem conta, quando alguma oferta expira', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.expirarVencidas(new Date('2026-12-11T03:30:00Z'))

    // Assert
    expect(registro.registrarSemConta).toHaveBeenCalledWith('oferta.expirada')
  })

  it('CA-11 · não registra nada quando nenhuma oferta expira', async () => {
    // Arrange
    const { service, prisma, registro } = montar()
    prisma.oferta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    await service.expirarVencidas(new Date('2026-12-11T03:30:00Z'))

    // Assert
    expect(registro.registrarSemConta).not.toHaveBeenCalled()
  })
})

describe('OfertasService.confirmarRetirada (SPEC-012)', () => {
  function comRetirada(codigo = 'K7M2QX') {
    const tx = {
      oferta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      proposta: { update: vi.fn().mockResolvedValue({}) },
    }
    const prisma = {
      oferta: {
        findFirst: vi.fn().mockResolvedValue({
          situacao: 'conectada',
          propostas: [
            { id: 'p1', codigoDeRetirada: codigo, errosDeRetirada: 0, errosDeRetiradaDesde: null },
          ],
        }),
      },
      proposta: { update: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn((gravar: (cliente: typeof tx) => Promise<boolean>) => gravar(tx)),
    }
    const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
    const service = new OfertasService(
      prisma as unknown as PrismaService,
      registro as unknown as RegistroDeAcoes,
    )
    return { service, registro }
  }

  it('CA-15 · a retirada registra oferta.retirada só com a conta e o perfil, sem o código', async () => {
    // Arrange
    const { service, registro } = comRetirada()

    // Act
    await service.confirmarRetirada(ID_DA_OFERTA, 'K7M2QX', DOADOR)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'oferta.retirada',
      contaId: DOADOR.contaId,
      perfil: 'empresa',
    })
  })

  it('CA-15 · o código errado registra oferta.retirada-recusada, sem o código', async () => {
    // Arrange
    const { service, registro } = comRetirada()

    // Act
    const tentativa = service.confirmarRetirada(ID_DA_OFERTA, 'AAAAAA', DOADOR)

    // Assert
    await expect(tentativa).rejects.toThrow('Código não confere.')
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'oferta.retirada-recusada',
      contaId: DOADOR.contaId,
      perfil: 'empresa',
    })
  })
})
