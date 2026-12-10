import type { MockInstance } from 'vitest'

import { WebhooksService } from '../src/modulos/webhooks/webhooks.service.js'
import { type Ambiente, chamar, limparBanco, pedir, subir } from './apoio.js'

// Num arquivo à parte: o nestjs-pino guarda o logger no módulo, e a aplicação que sobe de novo leva
// o log dos testes seguintes para o fluxo dela
describe('webhooks depois de reiniciar (e2e, SPEC-023)', () => {
  let ambiente: Ambiente
  let envio: MockInstance<typeof fetch>

  beforeAll(async () => {
    ambiente = await subir()
    await limparBanco(ambiente.prisma)
  })

  afterAll(() => ambiente.app.close())

  it('CA-5 · a tentativa marcada antes do reinício sai na hora, pela aplicação nova', async () => {
    // Arrange
    envio = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 500 }))
    const pedido = await pedir(ambiente.app)
    await chamar(ambiente.app).post(`/pedidos/${pedido.id}/cancelamento`)
    const { em } = await ambiente.prisma.eventoDoWebhook.findFirstOrThrow({
      where: { pedidoId: pedido.id },
    })
    await ambiente.app.get(WebhooksService).rodada(em)
    await ambiente.app.close()
    ambiente = await subir()
    envio.mockResolvedValue(new Response(null, { status: 200 }))

    // Act
    await ambiente.app.get(WebhooksService).rodada(new Date(em.getTime() + 60 * 1000))

    // Assert
    expect(envio).toHaveBeenCalledTimes(2)
    const gravado = await ambiente.prisma.eventoDoWebhook.findFirstOrThrow({
      where: { pedidoId: pedido.id },
    })
    expect(gravado.envio).toBe('entregue')
  })
})
