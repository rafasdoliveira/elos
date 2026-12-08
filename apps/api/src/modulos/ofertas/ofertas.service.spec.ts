import {
  BadRequestException,
  ForbiddenException,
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
    },
  }
  const registro = { registrar: vi.fn() }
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
