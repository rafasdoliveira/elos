import type { RespostaDoPedidoDeEntrega } from '@elos/contratos'

import { ConfiguracaoService } from '../src/modulos/configuracao/configuracao.service.js'
import { AvancoService } from '../src/modulos/pedidos/avanco.service.js'
import { LimpezaService } from '../src/modulos/pedidos/limpeza.service.js'
import { Sorteio } from '../src/modulos/pedidos/sorteio.js'
import { type Ambiente, chamar, limparBanco, pedir, subir } from './apoio.js'

const DIA = 24 * 60

describe('avanço e limpeza dos pedidos (e2e)', () => {
  let ambiente: Ambiente
  let pedido: RespostaDoPedidoDeEntrega

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(async () => {
    await limparBanco(ambiente.prisma)
    pedido = await pedir(ambiente.app)
  })

  afterEach(() => vi.restoreAllMocks())

  afterAll(() => ambiente.app.close())

  function depoisDe(minutos: number): Date {
    return new Date(Date.parse(pedido.historico[0].em) + minutos * 60 * 1000)
  }

  function rodada(minutos: number): Promise<void> {
    return ambiente.app.get(AvancoService).rodada(depoisDe(minutos))
  }

  async function situacao(): Promise<string> {
    const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)
    return (resposta.body as RespostaDoPedidoDeEntrega).situacao
  }

  async function configurar(data: object): Promise<void> {
    await ambiente.prisma.configuracao.update({ where: { id: 1 }, data })
  }

  it('CA-13 · não avança antes de o tempo vencer', async () => {
    // Act
    await rodada(1.9)

    // Assert
    expect(await situacao()).toBe('recebido')
  })

  it('CA-13 · avança do recebido ao entregue nos tempos da configuração', async () => {
    // Act
    for (const minutos of [2, 11, 12, 12.5, 13, 41, 42]) await rodada(minutos)

    // Assert
    const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)
    expect((resposta.body as RespostaDoPedidoDeEntrega).historico).toEqual([
      { situacao: 'recebido', em: depoisDe(0).toISOString() },
      { situacao: 'entregador-designado', em: depoisDe(2).toISOString() },
      { situacao: 'coletado', em: depoisDe(12).toISOString() },
      { situacao: 'a-caminho-da-entrega', em: depoisDe(13).toISOString() },
      { situacao: 'entregue', em: depoisDe(42).toISOString() },
    ])
  })

  it('CA-14 · fica sem entregador com a falha em 100%', async () => {
    // Arrange
    await configurar({ falhaSemEntregador: 100 })

    // Act
    await rodada(2)

    // Assert
    expect(await situacao()).toBe('sem-entregador')
  })

  it('CA-15 · é cancelado pelo entregador com a falha em 100%', async () => {
    // Arrange
    await configurar({ falhaCancelamento: 100 })
    await rodada(2)

    // Act
    await rodada(12)

    // Assert
    const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)
    expect(resposta.body).toMatchObject({
      situacao: 'cancelado',
      motivoDoCancelamento: 'entregador',
    })
  })

  it('CA-16 · sorteia cada falha uma vez por pedido, e em 0% nenhuma acontece', async () => {
    // Arrange
    const sorteio = vi.spyOn(ambiente.app.get(Sorteio), 'acontece')

    // Act
    for (const minutos of [1, 2, 5, 12, 13, 20, 42, 50]) await rodada(minutos)

    // Assert
    expect(await situacao()).toBe('entregue')
    expect(sorteio).toHaveBeenCalledTimes(2)
  })

  it('CA-17 · não avança nem sorteia falha no modo manual', async () => {
    // Arrange
    await configurar({ modoManual: true, falhaSemEntregador: 100 })
    const sorteio = vi.spyOn(ambiente.app.get(Sorteio), 'acontece')

    // Act
    await rodada(100)

    // Assert
    expect(await situacao()).toBe('recebido')
    expect(sorteio).not.toHaveBeenCalled()
  })

  it('CA-19 · apaga endereços e contatos 30 dias depois do fim, e guarda o resto', async () => {
    // Arrange
    await configurar({ falhaSemEntregador: 100 })
    await rodada(2)

    // Act
    await ambiente.app.get(LimpezaService).limpar(depoisDe(2 + 30 * DIA + 1))

    // Assert
    const gravado = await ambiente.prisma.pedido.findUniqueOrThrow({
      where: { id: pedido.id },
      include: { cotacao: true, historico: true },
    })
    expect(gravado).toMatchObject({
      enderecoDeColeta: null,
      contatoDeColeta: null,
      enderecoDeEntrega: null,
      contatoDeEntrega: null,
      situacao: 'sem-entregador',
      cotacao: { cepDeColeta: null, cepDeEntrega: null, valorEmCentavos: 3257 },
    })
    expect(gravado.historico).toHaveLength(2)
  })

  it.each([
    ['terminou há menos de 30 dias', 100, 2 + 30 * DIA - 1],
    ['ainda está em andamento', 0, 60 * DIA],
  ])('CA-19 · guarda o endereço do pedido que %s', async (_caso, falha, minutos) => {
    // Arrange
    await configurar({ falhaSemEntregador: falha })
    await rodada(2)

    // Act
    await ambiente.app.get(LimpezaService).limpar(depoisDe(minutos))

    // Assert
    const gravado = await ambiente.prisma.pedido.findUniqueOrThrow({ where: { id: pedido.id } })
    expect(gravado.enderecoDeColeta).toBe('Rua Exemplo das Flores, 120')
  })

  describe('previsão da coleta (SPEC-028)', () => {
    async function consultar(): Promise<RespostaDoPedidoDeEntrega> {
      const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)
      return resposta.body as RespostaDoPedidoDeEntrega
    }

    it('CA-1 · em entregador-designado, o GET traz a previsão: a designação mais o tempo até a coleta', async () => {
      // Act
      await rodada(2)

      // Assert
      expect((await consultar()).coletaPrevistaEm).toBe(depoisDe(12).toISOString())
    })

    it('CA-1 · o evento da designação leva a mesma previsão', async () => {
      // Act
      await rodada(2)

      // Assert
      const evento = await ambiente.prisma.eventoDoWebhook.findFirstOrThrow({
        where: { pedidoId: pedido.id, situacao: 'entregador-designado' },
      })
      expect(evento.coletaPrevistaEm?.toISOString()).toBe(depoisDe(12).toISOString())
    })

    it('CA-1 · usa o tempo até a coleta da configuração na hora da designação', async () => {
      // Arrange
      await configurar({ minutosAteColeta: 25 })

      // Act
      await rodada(2)

      // Assert
      expect((await consultar()).coletaPrevistaEm).toBe(depoisDe(27).toISOString())
    })

    it('CA-1 · em recebido, o GET não traz a previsão', async () => {
      // Act
      const corpo = await consultar()

      // Assert
      expect(corpo).not.toHaveProperty('coletaPrevistaEm')
    })

    it('CA-1 · em coletado e depois, o GET não traz a previsão', async () => {
      // Arrange
      await rodada(2)

      // Act
      await rodada(12)

      // Assert
      const corpo = await consultar()
      expect(corpo.situacao).toBe('coletado')
      expect(corpo).not.toHaveProperty('coletaPrevistaEm')
    })
  })

  it('CA-1 · começa com a configuração da spec', async () => {
    // Act
    const { minutosAteDesignar, minutosAteColeta, minutosAteEntrega } = await ambiente.app
      .get(ConfiguracaoService)
      .ler()

    // Assert
    expect([minutosAteDesignar, minutosAteColeta, minutosAteEntrega]).toEqual([2, 10, 30])
  })
})
