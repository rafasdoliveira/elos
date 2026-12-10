import { createHmac } from 'node:crypto'

import type { RespostaDoPedidoDeEntrega } from '@elos/contratos'
import type { MockInstance } from 'vitest'

import { AvancoService } from '../src/modulos/pedidos/avanco.service.js'
import { WebhooksService } from '../src/modulos/webhooks/webhooks.service.js'
import { type Ambiente, chamar, limparBanco, pedir, subir } from './apoio.js'

const MINUTO = 60 * 1000
const URL_DOS_EVENTOS = 'http://entregas.invalid/provedor/eventos'

describe('webhooks da mudança de situação (e2e, SPEC-023)', () => {
  let ambiente: Ambiente
  let pedido: RespostaDoPedidoDeEntrega
  let envio: MockInstance<typeof fetch>

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(async () => {
    await limparBanco(ambiente.prisma)
    pedido = await pedir(ambiente.app)
    envio = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }))
  })

  afterEach(() => vi.restoreAllMocks())

  afterAll(() => ambiente.app.close())

  function rodada(agora: Date): Promise<void> {
    return ambiente.app.get(WebhooksService).rodada(agora)
  }

  async function cancelar(): Promise<Date> {
    await chamar(ambiente.app).post(`/pedidos/${pedido.id}/cancelamento`)
    const evento = await ambiente.prisma.eventoDoWebhook.findFirstOrThrow({
      where: { pedidoId: pedido.id },
    })
    return evento.em
  }

  function depois(inicio: Date, minutos: number): Date {
    return new Date(inicio.getTime() + minutos * MINUTO)
  }

  function chamada(indice = 0) {
    // O serviço chama fetch(URL, { body: string })
    const [url, opcoes] = (envio.mock.calls[indice] ?? []) as [URL, RequestInit & { body: string }]
    const cabecalhos = new Headers(opcoes.headers)
    return { url: url.href, corpo: opcoes.body, cabecalhos }
  }

  async function evento() {
    return ambiente.prisma.eventoDoWebhook.findFirstOrThrow({
      where: { pedidoId: pedido.id },
      include: { tentativas: { orderBy: { numero: 'asc' } } },
    })
  }

  it('CA-1 (SPEC-028) · o evento da designação leva a previsão da coleta', async () => {
    // Arrange
    const designado = new Date(Date.parse(pedido.historico[0].em) + 2 * MINUTO)
    await ambiente.app.get(AvancoService).rodada(designado)

    // Act
    await rodada(designado)

    // Assert
    expect(JSON.parse(chamada().corpo)).toMatchObject({
      situacao: 'entregador-designado',
      coletaPrevistaEm: depois(designado, 10).toISOString(),
    })
  })

  it('CA-1 (SPEC-028) · o evento das outras situações vai sem a previsão', async () => {
    // Arrange
    const em = await cancelar()

    // Act
    await rodada(em)

    // Assert
    expect(JSON.parse(chamada().corpo)).not.toHaveProperty('coletaPrevistaEm')
  })

  it('CA-1 · a mudança de situação sai assinada para o serviço de entregas, sem endereço nem contato', async () => {
    // Arrange
    const em = await cancelar()

    // Act
    await rodada(em)

    // Assert
    const { url, corpo, cabecalhos } = chamada()
    expect(url).toBe(URL_DOS_EVENTOS)
    expect(JSON.parse(corpo)).toEqual({
      id: (await evento()).id,
      pedido: pedido.id,
      referencia: pedido.referencia,
      situacao: 'cancelado',
      motivoDoCancelamento: 'cliente',
      em: em.toISOString(),
    })
    const timestamp = cabecalhos.get('x-timestamp') ?? ''
    // A hora do envio: a da rodada mais o que ela já levou
    expect(Number(timestamp) - Math.floor(em.getTime() / 1000)).toBeOneOf([0, 1])
    const esperada = createHmac('sha256', process.env.SIMULADOR_SEGREDO_DO_WEBHOOK ?? '')
      .update(`${timestamp}.${corpo}`)
      .digest('hex')
    expect(cabecalhos.get('x-assinatura')).toBe(`sha256=${esperada}`)
    expect(cabecalhos.get('x-trace-id')).toMatch(/^[0-9a-f]{32}$/)
    expect(corpo).not.toMatch(/Rua Exemplo|Av\. Exemplo|90000-000/)
  })

  it('CA-1 · a mudança pelo avanço automático também sai para o serviço de entregas', async () => {
    // Arrange
    const criadoEm = Date.parse(pedido.historico[0].em)
    await ambiente.app.get(AvancoService).rodada(new Date(criadoEm + 2 * MINUTO))
    const avanco = await evento()

    // Act
    await rodada(avanco.em)

    // Assert
    expect(JSON.parse(chamada().corpo)).toMatchObject({
      pedido: pedido.id,
      situacao: 'entregador-designado',
    })
  })

  it('CA-2 · com resposta 2xx, grava a tentativa, marca como entregue e não envia de novo', async () => {
    // Arrange
    const em = await cancelar()
    await rodada(em)

    // Act
    await rodada(depois(em, 120))

    // Assert
    expect(envio).toHaveBeenCalledTimes(1)
    const gravado = await evento()
    expect(gravado).toMatchObject({ envio: 'entregue', proximaEm: null })
    expect(gravado.tentativas).toEqual([expect.objectContaining({ numero: 1, em, status: 200 })])
  })

  it('CA-3 · sem 2xx, grava o status e marca a próxima tentativa para 1 minuto depois', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockResolvedValue(new Response(null, { status: 503 }))

    // Act
    await rodada(em)

    // Assert
    const gravado = await evento()
    expect(gravado).toMatchObject({ envio: 'pendente', proximaEm: depois(em, 1) })
    expect(gravado.tentativas).toEqual([expect.objectContaining({ numero: 1, status: 503 })])
  })

  it('CA-3 · sem conexão, grava a tentativa sem status', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockRejectedValue(new TypeError('fetch failed'))

    // Act
    await rodada(em)

    // Assert
    expect((await evento()).tentativas).toEqual([
      expect.objectContaining({ numero: 1, status: null }),
    ])
  })

  it('CA-3 · tenta de novo na hora marcada, com o mesmo id e uma assinatura nova', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockResolvedValueOnce(new Response(null, { status: 500 }))
    await rodada(em)
    await rodada(depois(em, 0.5))

    // Act
    await rodada(depois(em, 1))

    // Assert
    expect(envio).toHaveBeenCalledTimes(2)
    const [primeira, segunda] = [chamada(0), chamada(1)]
    expect(JSON.parse(segunda.corpo)).toEqual(JSON.parse(primeira.corpo))
    expect(segunda.cabecalhos.get('x-assinatura')).not.toBe(primeira.cabecalhos.get('x-assinatura'))
    expect((await evento()).envio).toBe('entregue')
  })

  it('CA-3 · os intervalos crescem: 1, 2, 4, 8, 16 e 30 minutos, e depois 60', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockResolvedValue(new Response(null, { status: 500 }))
    const proximas: number[] = []
    let agora = em

    // Act
    for (let i = 0; i < 8; i++) {
      await rodada(agora)
      const { proximaEm } = await evento()
      proximas.push(((proximaEm?.getTime() ?? 0) - agora.getTime()) / MINUTO)
      agora = proximaEm ?? agora
    }

    // Assert
    expect(proximas).toEqual([1, 2, 4, 8, 16, 30, 60, 60])
  })

  it('CA-4 · 24 horas sem 2xx desde a primeira tentativa, marca como esgotado e não tenta mais', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockResolvedValue(new Response(null, { status: 500 }))
    await rodada(em)
    await ambiente.prisma.eventoDoWebhook.updateMany({
      where: { pedidoId: pedido.id },
      data: { proximaEm: depois(em, 24 * 60) },
    })
    envio.mockClear()
    ambiente.logs.length = 0

    // Act
    await rodada(depois(em, 24 * 60))

    // Assert
    expect(envio).not.toHaveBeenCalled()
    expect(await evento()).toMatchObject({ envio: 'esgotado', proximaEm: null })
    expect(ambiente.logs.join('\n')).toContain('"acao":"webhook.esgotado"')
  })

  it('CA-16 · a tentativa sem 2xx registra webhook.falhou com o status', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockResolvedValueOnce(new Response(null, { status: 503 }))
    ambiente.logs.length = 0

    // Act
    await rodada(em)

    // Assert
    const falhou = ambiente.logs
      .map((linha) => JSON.parse(linha) as Record<string, unknown>)
      .find((linha) => linha.acao === 'webhook.falhou')
    expect(falhou).toMatchObject({ pedidoId: pedido.id, tentativa: 1, status: 503 })
  })

  it('CA-16 · o log do envio tem o pedido, a situação, a tentativa e o status, sem segredo nem endereço', async () => {
    // Arrange
    const em = await cancelar()
    envio.mockResolvedValueOnce(new Response(null, { status: 500 }))
    await rodada(em)
    ambiente.logs.length = 0

    // Act
    await rodada(depois(em, 1))

    // Assert
    const linhas = ambiente.logs.join('\n')
    const enviado = ambiente.logs
      .map((linha) => JSON.parse(linha) as Record<string, unknown>)
      .find((linha) => linha.acao === 'webhook.enviado')
    expect(enviado).toMatchObject({
      pedidoId: pedido.id,
      situacao: 'cancelado',
      tentativa: 2,
      status: 200,
    })
    expect(linhas).not.toContain(process.env.SIMULADOR_SEGREDO_DO_WEBHOOK)
    expect(linhas).not.toMatch(/sha256=|Rua Exemplo|90000-000/)
  })
})
