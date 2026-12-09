import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { PropostasService } from './propostas.service.js'

const INSTITUICAO: Sessao = {
  contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
  perfil: 'instituicao',
}
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const AGORA = new Date('2026-12-09T12:00:00Z')

function montar() {
  const tx = {
    proposta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    necessidade: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    oferta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  }
  const prisma = {
    proposta: {
      findFirst: vi.fn().mockResolvedValue({
        situacao: 'pendente',
        prazo: new Date('2026-12-09T14:00:00Z'),
        ofertaId: 'oferta',
        necessidadeId: 'necessidade',
        necessidade: { id: 'necessidade', quantidade: 60, atendido: 0 },
      }),
    },
    $transaction: vi.fn((gravar: (cliente: typeof tx) => Promise<void>) => gravar(tx)),
  }
  const registro = { registrar: vi.fn() }
  const service = new PropostasService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
  )
  return { service, registro }
}

describe('PropostasService', () => {
  it('CA-18 · o aceite registra proposta.aceita só com a conta e o perfil', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.aceitar(ID, 60, INSTITUICAO, AGORA)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'proposta.aceita',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
    })
  })

  it('CA-18 · a recusa registra proposta.recusada só com a conta e o perfil', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.recusar(ID, INSTITUICAO, AGORA)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'proposta.recusada',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
    })
  })
})
