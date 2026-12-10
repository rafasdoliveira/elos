import type { ConfigService } from '@nestjs/config'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { AcompanhamentoService, INTERVALO_MS } from './acompanhamento.service.js'
import type { Simulador } from './simulador.js'

const REFERENCIA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const TOKEN = 't'.repeat(32)
const CONFIG = {
  getOrThrow: (chave: string) => ({ API_URL: 'http://api:3000', ENTREGAS_TOKEN: TOKEN })[chave],
} as unknown as ConfigService

function entrega(dados: Record<string, unknown> = {}) {
  return {
    referencia: REFERENCIA,
    codigo: 'ENT-K7Q2',
    veiculo: 'moto',
    valorEmCentavos: 1308,
    situacao: 'recebido',
    situacaoEm: new Date('2026-12-10T12:00:00.000Z'),
    avisada: 'recebido',
    // Sem webhook desde a criação, há mais de 5 minutos: a rodada consulta (SPEC-023, CA-14)
    criadaEm: new Date('2026-12-01T12:00:00.000Z'),
    ultimoEventoEm: null as Date | null,
    ...dados,
  }
}

function montar(
  guardada: ReturnType<typeof entrega>,
  situacaoNoProvedor: string,
  coletaPrevistaEm?: string,
) {
  const prisma = {
    entrega: {
      findMany: vi.fn().mockResolvedValue([guardada]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        ...guardada,
        situacao: situacaoNoProvedor,
        situacaoEm: new Date('2026-12-10T12:40:00.000Z'),
        coletaPrevistaEm: coletaPrevistaEm ? new Date(coletaPrevistaEm) : null,
      }),
      update: vi.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ ...guardada, ...args.data }),
      ),
    },
  }
  const simulador = {
    consultar: vi.fn().mockResolvedValue({
      id: 'ENT-K7Q2',
      referencia: REFERENCIA,
      veiculo: 'moto',
      distanciaEmKm: 5.8,
      valorEmCentavos: 1308,
      situacao: situacaoNoProvedor,
      ...(coletaPrevistaEm && { coletaPrevistaEm }),
      historico: [{ situacao: situacaoNoProvedor, em: '2026-12-10T12:40:00.000Z' }],
    }),
  }
  const servico = new AcompanhamentoService(
    prisma as unknown as PrismaService,
    simulador as unknown as Simulador,
    CONFIG,
  )
  return { servico, prisma, simulador }
}

afterEach(() => vi.restoreAllMocks())

describe('AcompanhamentoService', () => {
  it('CA-2 (SPEC-028) · a consulta de 5 minutos grava a previsão da coleta do pedido', async () => {
    // Arrange
    const { servico, prisma } = montar(
      entrega(),
      'entregador-designado',
      '2026-12-10T12:50:00.000Z',
    )
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }))

    // Act
    await servico.acompanhar()

    // Assert
    expect(prisma.entrega.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          coletaPrevistaEm: new Date('2026-12-10T12:50:00.000Z'),
        }) as object,
      }),
    )
  })

  it('CA-2 (SPEC-028) · o aviso à api leva a mesma previsão da coleta', async () => {
    // Arrange
    const { servico } = montar(entrega(), 'entregador-designado', '2026-12-10T12:50:00.000Z')
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }))

    // Act
    await servico.acompanhar()

    // Assert
    const [, opcoes] = (fetch.mock.calls[0] ?? []) as [URL, RequestInit]
    expect(JSON.parse(opcoes.body as string)).toMatchObject({
      situacao: 'entregador-designado',
      coletaPrevistaEm: '2026-12-10T12:50:00.000Z',
    })
  })

  it('CA-2 (SPEC-028) · sem previsão no pedido, o aviso vai sem o campo', async () => {
    // Arrange
    const { servico } = montar(entrega(), 'coletado')
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }))

    // Act
    await servico.acompanhar()

    // Assert
    const [, opcoes] = (fetch.mock.calls[0] ?? []) as [URL, RequestInit]
    expect(JSON.parse(opcoes.body as string)).not.toHaveProperty('coletaPrevistaEm')
  })

  it('CA-14 · avisa a api, com o token, quando a entrega muda para entregue', async () => {
    // Arrange
    const { servico, prisma } = montar(entrega(), 'entregue')
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }))

    // Act
    await servico.acompanhar()

    // Assert
    const [url, opcoes] = (fetch.mock.calls[0] ?? []) as [URL, RequestInit]
    expect(url.href).toBe('http://api:3000/interno/entregas/eventos')
    expect((opcoes.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(opcoes.body as string)).toEqual({
      referencia: REFERENCIA,
      codigo: 'ENT-K7Q2',
      situacao: 'entregue',
      em: '2026-12-10T12:40:00.000Z',
    })
    expect(prisma.entrega.update).toHaveBeenLastCalledWith({
      where: { referencia: REFERENCIA },
      data: { avisada: 'entregue' },
    })
  })

  it('CA-14 · com a api fora, não marca como avisada e tenta na próxima rodada', async () => {
    // Arrange
    const { servico, prisma } = montar(entrega(), 'coletado')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }))

    // Act
    await servico.acompanhar()

    // Assert
    const marcacoes = prisma.entrega.update.mock.calls.filter(([args]) => 'avisada' in args.data)
    expect(marcacoes).toHaveLength(0)
  })

  it('sem mudança no provedor e já avisada, não chama a api', async () => {
    // Arrange
    const { servico } = montar(entrega(), 'recebido')
    const fetch = vi.spyOn(globalThis, 'fetch')

    // Act
    await servico.acompanhar()

    // Assert
    expect(fetch).not.toHaveBeenCalled()
  })

  it('entrega já no fim e ainda não avisada sai sem consultar o provedor', async () => {
    // Arrange
    const { servico, simulador } = montar(
      entrega({ situacao: 'entregue', avisada: 'coletado' }),
      'entregue',
    )
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }))

    // Act
    await servico.acompanhar()

    // Assert
    expect(simulador.consultar).not.toHaveBeenCalled()
  })

  it('SPEC-023 CA-14 · a entrega com webhook nos últimos 5 minutos não é consultada', async () => {
    // Arrange
    const agora = new Date('2026-12-10T13:00:00.000Z')
    const { servico, simulador } = montar(
      entrega({ ultimoEventoEm: new Date('2026-12-10T12:56:00.000Z') }),
      'coletado',
    )

    // Act
    await servico.acompanhar(agora)

    // Assert
    expect(simulador.consultar).not.toHaveBeenCalled()
  })

  it('SPEC-023 CA-14 · a entrega sem webhook há mais de 5 minutos é consultada e a api avisada', async () => {
    // Arrange
    const agora = new Date('2026-12-10T13:00:00.000Z')
    const { servico, simulador, prisma } = montar(
      entrega({ ultimoEventoEm: new Date('2026-12-10T12:54:00.000Z') }),
      'coletado',
    )
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }))

    // Act
    await servico.acompanhar(agora)

    // Assert
    expect(simulador.consultar).toHaveBeenCalledWith('ENT-K7Q2')
    expect(prisma.entrega.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ situacao: 'coletado' }) }),
    )
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('SPEC-023 CA-14 · a rodada de consulta passa a cada 5 minutos', () => {
    // Assert
    expect(INTERVALO_MS).toBe(5 * 60 * 1000)
  })
})
