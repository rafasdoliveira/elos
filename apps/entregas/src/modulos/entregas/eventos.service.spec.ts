import { createHmac } from 'node:crypto'

import { Logger } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import { Prisma } from '../../generated/prisma/client.js'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { AcompanhamentoService } from './acompanhamento.service.js'
import { EventosService } from './eventos.service.js'

const SEGREDO = 's'.repeat(32)
const AGORA = new Date('2026-12-10T12:31:00.000Z')
const ENTREGA = {
  referencia: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
  codigo: 'ENT-K7Q2',
  situacao: 'entregador-designado',
  situacaoEm: new Date('2026-12-10T12:00:00.000Z'),
  avisada: 'entregador-designado',
}

function montar(
  segredo: string | undefined,
  {
    conhecida = true,
    repetido = false,
    aoAtualizar = (_args: unknown) => undefined as unknown,
  }: { conhecida?: boolean; repetido?: boolean; aoAtualizar?: (args: unknown) => unknown } = {},
) {
  const tx = {
    eventoRecebido: {
      create: repetido
        ? vi.fn().mockRejectedValue(
            new Prisma.PrismaClientKnownRequestError('repetido', {
              code: 'P2002',
              clientVersion: 'teste',
            }),
          )
        : vi.fn().mockResolvedValue({}),
    },
    entrega: {
      updateMany: vi.fn((args: unknown) => {
        aoAtualizar(args)
        return Promise.resolve({ count: conhecida ? 1 : 0 })
      }),
      findUnique: vi.fn().mockResolvedValue(conhecida ? ENTREGA : null),
      update: vi.fn((args: { data: object }) => Promise.resolve({ ...ENTREGA, ...args.data })),
    },
  }
  const prisma = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) }
  const acompanhamento = { avisarSePreciso: vi.fn().mockResolvedValue(undefined) }
  const config = { get: () => segredo }
  return () =>
    new EventosService(
      prisma as unknown as PrismaService,
      acompanhamento as unknown as AcompanhamentoService,
      config as unknown as ConfigService,
    )
}

function assinado(dados: object, segredo = SEGREDO) {
  const corpo = Buffer.from(JSON.stringify(dados))
  const timestamp = String(Math.floor(AGORA.getTime() / 1000))
  const hmac = createHmac('sha256', segredo).update(`${timestamp}.`).update(corpo).digest('hex')
  return { corpo, cabecalhos: { timestamp, assinatura: `sha256=${hmac}` } }
}

const EVENTO = {
  id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
  pedido: 'ENT-K7Q2',
  referencia: ENTREGA.referencia,
  situacao: 'coletado',
  em: '2026-12-10T12:30:00.000Z',
}

afterEach(() => vi.restoreAllMocks())

describe('EventosService (SPEC-023)', () => {
  it('CA-2 (SPEC-028) · o webhook com a previsão da coleta a grava com a situação', async () => {
    // Arrange
    const tx = { updateMany: vi.fn() }
    const criar = montar(SEGREDO, { aoAtualizar: tx.updateMany })
    const { corpo, cabecalhos } = assinado({
      ...EVENTO,
      situacao: 'entregador-designado',
      coletaPrevistaEm: '2026-12-10T12:40:00.000Z',
    })

    // Act
    await criar().receber(corpo, cabecalhos, AGORA)

    // Assert
    expect(tx.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          situacao: 'entregador-designado',
          coletaPrevistaEm: new Date('2026-12-10T12:40:00.000Z'),
        }) as object,
      }),
    )
  })

  it('CA-2 (SPEC-028) · o webhook sem a previsão apaga a que estava gravada', async () => {
    // Arrange
    const tx = { updateMany: vi.fn() }
    const criar = montar(SEGREDO, { aoAtualizar: tx.updateMany })
    const { corpo, cabecalhos } = assinado(EVENTO)

    // Act
    await criar().receber(corpo, cabecalhos, AGORA)

    // Assert
    expect(tx.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ coletaPrevistaEm: null }) as object,
      }),
    )
  })

  it.each([undefined, 'a'.repeat(31)])('CA-15 · não sobe com o segredo %j', (segredo) => {
    // Act
    const subir = montar(segredo)

    // Assert
    expect(subir).toThrow('SIMULADOR_SEGREDO_DO_WEBHOOK precisa de 32 caracteres ou mais.')
  })

  it('CA-16 · o recebimento registra evento.recebido com o pedido e a situação, sem o corpo nem a assinatura', async () => {
    // Arrange
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const { corpo, cabecalhos } = assinado(EVENTO)

    // Act
    await montar(SEGREDO)().receber(corpo, cabecalhos, AGORA)

    // Assert
    expect(log).toHaveBeenCalledWith(
      { acao: 'evento.recebido', pedido: 'ENT-K7Q2', situacao: 'coletado' },
      'evento.recebido',
    )
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/sha256=|1a2b3c4d|7d3c1f9e/)
  })

  it('CA-16 · a recusa registra evento.recusado com o motivo, sem a assinatura', async () => {
    // Arrange
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { corpo, cabecalhos } = assinado(EVENTO, 'o'.repeat(32))

    // Act
    const recebido = montar(SEGREDO)().receber(corpo, cabecalhos, AGORA)

    // Assert
    await expect(recebido).rejects.toThrow('Assinatura inválida.')
    expect(aviso).toHaveBeenCalledWith(
      { acao: 'evento.recusado', motivo: 'assinatura' },
      'evento.recusado',
    )
  })

  it.each([
    ['evento.repetido', { repetido: true }],
    ['evento.ignorado', { conhecida: false }],
  ])('CA-16 · registra %s com o pedido e a situação', async (acao, opcoes) => {
    // Arrange
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const { corpo, cabecalhos } = assinado(EVENTO)

    // Act
    await montar(SEGREDO, opcoes)().receber(corpo, cabecalhos, AGORA)

    // Assert
    expect(log).toHaveBeenCalledWith({ acao, pedido: 'ENT-K7Q2', situacao: 'coletado' }, acao)
  })
})
