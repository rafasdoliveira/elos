import type { ConfigService } from '@nestjs/config'

import { ErroDaApi } from '../../compartilhado/erros/erro-da-api.js'
import { Simulador } from './simulador.js'

const CONFIG = {
  getOrThrow: (chave: string) =>
    ({ SIMULADOR_URL: 'http://simulador:3002', SIMULADOR_CHAVE_DE_API: 'c'.repeat(32) })[chave],
} as unknown as ConfigService

const PEDIDO = {
  id: 'ENT-K7Q2',
  referencia: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
  veiculo: 'moto',
  distanciaEmKm: 5.8,
  valorEmCentavos: 1308,
  situacao: 'recebido',
  historico: [{ situacao: 'recebido', em: '2026-12-10T12:00:00.000Z' }],
}

function responder(status: number, corpo: unknown) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(corpo), { status }))
}

afterEach(() => vi.restoreAllMocks())

describe('Simulador', () => {
  it('manda a chave e devolve o pedido lido pelo contrato', async () => {
    // Arrange
    const fetch = responder(200, PEDIDO)

    // Act
    const pedido = await new Simulador(CONFIG).consultar('ENT-K7Q2')

    // Assert
    expect(pedido.id).toBe('ENT-K7Q2')
    const [url, opcoes] = (fetch.mock.calls[0] ?? []) as [URL, RequestInit]
    expect(url.href).toBe('http://simulador:3002/pedidos/ENT-K7Q2')
    expect((opcoes.headers as Record<string, string>).authorization).toBe(
      `Bearer ${'c'.repeat(32)}`,
    )
  })

  it('passa adiante o 409 da cotação vencida, com a mensagem do provedor', async () => {
    // Arrange
    responder(409, {
      status: 409,
      mensagem: 'Cotação vencida. Peça uma nova cotação.',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    })

    // Act
    const pedido = new Simulador(CONFIG).consultar('ENT-K7Q2')

    // Assert
    await expect(pedido).rejects.toMatchObject({
      status: 409,
      message: 'Cotação vencida. Peça uma nova cotação.',
    })
  })

  it('CA-4 · sem resposta do provedor, responde 502', async () => {
    // Arrange
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'))

    // Act
    const cotacao = new Simulador(CONFIG).cotar({
      veiculo: 'moto',
      coleta: { cep: '60110000' },
      entrega: { cep: '60115150' },
    })

    // Assert
    await expect(cotacao).rejects.toBeInstanceOf(ErroDaApi)
    await expect(cotacao).rejects.toMatchObject({ status: 502 })
  })

  it('resposta fora do contrato vira 502', async () => {
    // Arrange
    responder(200, { ...PEDIDO, nome: 'Padaria', id: 'X' })

    // Act
    const pedido = new Simulador(CONFIG).consultar('ENT-K7Q2')

    // Assert
    await expect(pedido).rejects.toMatchObject({ status: 502 })
  })
})
