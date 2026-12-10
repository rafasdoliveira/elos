import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { AvisosAoDoadorService } from './avisos-ao-doador.service.js'
import { DevolucaoService } from './devolucao.service.js'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const AGORA = new Date('2026-12-09T12:00:00Z')

function montar({ devolvida = true } = {}) {
  const tx = {
    proposta: {
      updateMany: vi.fn().mockResolvedValue({ count: devolvida ? 1 : 0 }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        quantidadeAceita: null,
        ofertaId: 'oferta',
        necessidadeId: 'necessidade',
        oferta: { produto: 'Arroz', validade: new Date('2026-12-20') },
        necessidade: {
          instituicao: { contaId: 'conta-da-instituicao', conta: { email: 'i@elos.test' } },
        },
      }),
    },
    necessidade: { update: vi.fn(), updateMany: vi.fn() },
    oferta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  }
  const prisma = { $transaction: vi.fn((gravar: (cliente: typeof tx) => unknown) => gravar(tx)) }
  const avisos = { coletaQueNaoVem: vi.fn().mockResolvedValue(undefined) }
  const service = new DevolucaoService(
    prisma as unknown as PrismaService,
    avisos as unknown as AvisosAoDoadorService,
  )
  return { service, avisos }
}

describe('DevolucaoService', () => {
  it.each(['prazo', 'validade', 'desistencia'] as const)(
    'CA-16 (SPEC-028) · a devolução pelo motivo %s avisa o doador',
    async (motivo) => {
      // Arrange
      const { service, avisos } = montar()

      // Act
      await service.devolver(ID, motivo, AGORA)

      // Assert
      expect(avisos.coletaQueNaoVem).toHaveBeenCalledWith(ID, motivo)
    },
  )

  it('CA-16 (SPEC-028) · a proposta que já não pode ser devolvida não avisa o doador', async () => {
    // Arrange
    const { service, avisos } = montar({ devolvida: false })

    // Act
    await service.devolver(ID, 'prazo', AGORA)

    // Assert
    expect(avisos.coletaQueNaoVem).not.toHaveBeenCalled()
  })
})
