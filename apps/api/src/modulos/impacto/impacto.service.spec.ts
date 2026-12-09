import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { ImpactoService } from './impacto.service.js'

function concluida(i: number, retiradaEm: string, categoria = 'alimentos') {
  return {
    doadorId: `d${i}`,
    categoria,
    itens: [
      { quantidade: 10, pesoDaUnidade: 0.5 },
      { quantidade: 4, pesoDaUnidade: 2.25 },
    ],
    propostas: [{ retiradaEm: new Date(retiradaEm), necessidade: { instituicaoId: `i${i}` } }],
  }
}

function montar(ofertas: unknown[]) {
  const prisma = { oferta: { findMany: vi.fn().mockResolvedValue(ofertas) } }
  return { service: new ImpactoService(prisma as unknown as PrismaService), prisma }
}

const SEIS_EM_DEZEMBRO = Array.from({ length: 6 }, (_, i) =>
  concluida(i, '2026-12-05T15:00:00.000Z'),
)

describe('ImpactoService (SPEC-014)', () => {
  it('CA-7 · só busca ofertas concluídas', async () => {
    // Arrange
    const { service, prisma } = montar([])

    // Act
    await service.daPlataforma(new Date('2026-12-09T15:00:00Z'))

    // Assert
    expect(prisma.oferta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { situacao: 'concluida' } }),
    )
  })

  it('CA-8 · a retirada em 30/11 às 23:30 em Fortaleza entra no total e não em dezembro', async () => {
    // Arrange
    const ofertas = Array.from({ length: 6 }, (_, i) => concluida(i, '2026-12-01T02:30:00.000Z'))
    const { service } = montar(ofertas)

    // Act
    const impacto = await service.daPlataforma(new Date('2026-12-09T15:00:00Z'))

    // Assert
    expect(impacto.mes).toEqual({ emFormacao: true })
    expect(impacto.total).toMatchObject({ emFormacao: false, doacoes: 6 })
  })

  it('CA-9 · 10 itens de 0,5 kg e 4 de 2,25 kg somam 14,0 kg por oferta', async () => {
    // Arrange
    const { service } = montar(SEIS_EM_DEZEMBRO)

    // Act
    const impacto = await service.daPlataforma(new Date('2026-12-09T15:00:00Z'))

    // Assert
    expect(impacto.mes).toMatchObject({ categorias: [{ categoria: 'alimentos', kg: 84 }] })
  })

  it('CA-11 · dentro da hora, devolve o cálculo anterior sem buscar de novo', async () => {
    // Arrange
    const { service, prisma } = montar(SEIS_EM_DEZEMBRO)
    const primeiro = await service.daPlataforma(new Date('2026-12-09T15:00:00Z'))

    // Act
    const segundo = await service.daPlataforma(new Date('2026-12-09T15:59:00Z'))

    // Assert
    expect(segundo).toBe(primeiro)
    expect(prisma.oferta.findMany).toHaveBeenCalledTimes(1)
  })

  it('CA-11 · depois de uma hora, recalcula com a hora nova', async () => {
    // Arrange
    const { service, prisma } = montar(SEIS_EM_DEZEMBRO)
    await service.daPlataforma(new Date('2026-12-09T15:00:00Z'))

    // Act
    const novo = await service.daPlataforma(new Date('2026-12-09T16:00:00Z'))

    // Assert
    expect(novo.atualizadoEm).toBe('2026-12-09T16:00:00.000Z')
    expect(prisma.oferta.findMany).toHaveBeenCalledTimes(2)
  })
})

describe('ImpactoService (SPEC-016)', () => {
  it('CA-1 · 3 doações no mês, 2 de alimentos e 1 de higiene, e 1 em outubro', async () => {
    // Arrange
    const { service } = montar([
      concluida(1, '2026-12-02T15:00:00.000Z'),
      concluida(2, '2026-12-05T15:00:00.000Z'),
      concluida(3, '2026-12-07T15:00:00.000Z', 'higiene'),
      concluida(4, '2026-10-05T15:00:00.000Z'),
    ])

    // Act
    const impacto = await service.daInstituicao(
      { contaId: 'conta-da-instituicao', perfil: 'instituicao' },
      new Date('2026-12-09T15:00:00.000Z'),
    )

    // Assert
    expect(impacto).toEqual({
      mes: {
        doacoes: 3,
        categorias: [
          { categoria: 'alimentos', kg: 28 },
          { categoria: 'higiene', kg: 14 },
        ],
      },
      total: {
        doacoes: 4,
        categorias: [
          { categoria: 'alimentos', kg: 42 },
          { categoria: 'higiene', kg: 14 },
        ],
      },
    })
  })

  it('CA-5 · busca só as ofertas retiradas por uma necessidade da própria instituição', async () => {
    // Arrange
    const { service, prisma } = montar([])

    // Act
    await service.daInstituicao({ contaId: 'conta-da-instituicao', perfil: 'instituicao' })

    // Assert
    expect(prisma.oferta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          propostas: {
            some: {
              // Retirada (SPEC-012) ou entrega concluída (SPEC-019, CA-14)
              OR: [{ retiradaEm: { not: null } }, { entregueEm: { not: null } }],
              necessidade: { instituicao: { contaId: 'conta-da-instituicao' } },
            },
          },
          situacao: 'concluida',
        },
      }),
    )
  })
})
