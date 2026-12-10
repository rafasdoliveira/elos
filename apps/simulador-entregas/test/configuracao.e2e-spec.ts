import type { ConfiguracaoDaSimulacao, RespostaDoPedidoDeEntrega } from '@elos/contratos'
import request from 'supertest'

import { AvancoService } from '../src/modulos/pedidos/avanco.service.js'
import {
  type Ambiente,
  chamar,
  comoOperador,
  corpoDaCotacao,
  corpoDoPedido,
  cotar,
  entrar,
  limparBanco,
  pedir,
  subir,
  zerarLimiteDeEntrada,
} from './apoio.js'

const CAMINHO = '/operador/configuracao'

// Os valores iniciais da SPEC-017, sem as falhas
const INICIAL: ConfiguracaoDaSimulacao = {
  modoManual: false,
  minutosAteDesignar: 2,
  minutosAteColeta: 10,
  minutosAteEntrega: 30,
  falhaSemEntregador: 0,
  falhaCancelamento: 0,
  tarifas: {
    moto: { baseEmCentavos: 600, porKmEmCentavos: 122, prazoEmMinutos: 40 },
    carro: { baseEmCentavos: 1200, porKmEmCentavos: 307, prazoEmMinutos: 70 },
  },
}

const CARRO_NOVO = { baseEmCentavos: 2000, porKmEmCentavos: 100, prazoEmMinutos: 55 }
const COM_CARRO_NOVO = { ...INICIAL, tarifas: { ...INICIAL.tarifas, carro: CARRO_NOVO } }

async function restaurar({ prisma }: Ambiente): Promise<void> {
  const { tarifas, ...valores } = INICIAL
  await limparBanco(prisma)
  await prisma.configuracao.update({ where: { id: 1 }, data: valores })
  await prisma.tarifa.update({ where: { veiculo: 'moto' }, data: tarifas.moto })
  await prisma.tarifa.update({ where: { veiculo: 'carro' }, data: tarifas.carro })
}

function trocarComAChave({ app }: Ambiente, corpo: object) {
  return request(app.getHttpServer())
    .put(CAMINHO)
    .set('Authorization', `Bearer ${process.env.SIMULADOR_CHAVE_DE_API}`)
    .send(corpo)
}

describe('configuração da simulação (e2e, SPEC-027)', () => {
  let ambiente: Ambiente
  let cookie: string

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(async () => {
    await restaurar(ambiente)
    zerarLimiteDeEntrada(ambiente.app)
    cookie = await entrar(ambiente.app)
  })

  afterAll(async () => {
    await restaurar(ambiente)
    await ambiente.app.close()
  })

  function trocar(corpo: object) {
    return comoOperador(ambiente.app, cookie).put(CAMINHO).send(corpo)
  }

  async function lida(): Promise<unknown> {
    return (await comoOperador(ambiente.app, cookie).get(CAMINHO)).body
  }

  function rodada(pedido: RespostaDoPedidoDeEntrega, minutos: number): Promise<void> {
    const recebidoEm = Date.parse(pedido.historico[0].em)
    return ambiente.app.get(AvancoService).rodada(new Date(recebidoEm + minutos * 60 * 1000))
  }

  async function situacao(pedido: RespostaDoPedidoDeEntrega): Promise<string> {
    const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)
    return (resposta.body as RespostaDoPedidoDeEntrega).situacao
  }

  it('CA-1 · lê a configuração e a URL do webhook, sem o segredo', async () => {
    // Act
    const resposta = await comoOperador(ambiente.app, cookie).get(CAMINHO)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({
      ...INICIAL,
      urlDoWebhook: 'http://entregas.invalid/provedor/eventos',
    })
  })

  it('CA-2 · a leitura seguinte traz os valores novos', async () => {
    // Arrange
    const nova = {
      modoManual: true,
      minutosAteDesignar: 0,
      minutosAteColeta: 1,
      minutosAteEntrega: 3,
      falhaSemEntregador: 20,
      falhaCancelamento: 30,
      tarifas: {
        moto: { baseEmCentavos: 700, porKmEmCentavos: 150, prazoEmMinutos: 20 },
        carro: CARRO_NOVO,
      },
    }

    // Act
    const resposta = await trocar(nova)

    // Assert
    expect(resposta.status).toBe(204)
    expect(await lida()).toMatchObject(nova)
  })

  it('CA-2 · a cotação seguinte usa a tarifa e o prazo novos', async () => {
    // Arrange
    await trocar(COM_CARRO_NOVO)

    // Act
    const resposta = await chamar(ambiente.app).post('/cotacoes', corpoDaCotacao())

    // Assert
    expect(resposta.body).toMatchObject({ valorEmCentavos: 2670, prazoEmMinutos: 55 })
  })

  it('CA-3 · o pedido sai pelo valor da cotação feita antes da mudança', async () => {
    // Arrange
    const cotacao = await cotar(ambiente.app)
    await trocar(COM_CARRO_NOVO)

    // Act
    const resposta = await chamar(ambiente.app).post('/pedidos', corpoDoPedido(cotacao))

    // Assert
    expect(resposta.body).toMatchObject({ valorEmCentavos: 3257 })
  })

  it('CA-4 · o pedido em andamento segue o tempo novo', async () => {
    // Arrange
    const pedido = await pedir(ambiente.app)
    await trocar({ ...INICIAL, minutosAteDesignar: 0 })

    // Act
    await rodada(pedido, 0.1)

    // Assert
    expect(await situacao(pedido)).toBe('entregador-designado')
  })

  it('CA-4 · o pedido em andamento segue a chance de falha nova', async () => {
    // Arrange
    const pedido = await pedir(ambiente.app)
    await trocar({ ...INICIAL, falhaSemEntregador: 100 })

    // Act
    await rodada(pedido, 2)

    // Assert
    expect(await situacao(pedido)).toBe('sem-entregador')
  })

  it('CA-5 · com o modo manual ligado, o pedido não avança', async () => {
    // Arrange
    const pedido = await pedir(ambiente.app)
    await trocar({ ...INICIAL, modoManual: true })

    // Act
    await rodada(pedido, 60)

    // Assert
    expect(await situacao(pedido)).toBe('recebido')
  })

  it('CA-5 · desligado o modo manual, o pedido parado avança', async () => {
    // Arrange
    const pedido = await pedir(ambiente.app)
    await trocar({ ...INICIAL, modoManual: true })
    await rodada(pedido, 60)
    await trocar(INICIAL)

    // Act
    await rodada(pedido, 61)

    // Assert
    expect(await situacao(pedido)).toBe('entregador-designado')
  })

  it.each([
    ['um valor fora do limite', { ...COM_CARRO_NOVO, falhaCancelamento: 101 }],
    ['um campo a mais', { ...COM_CARRO_NOVO, segredo: 'x' }],
    ['um campo a menos', { tarifas: COM_CARRO_NOVO.tarifas }],
  ])('CA-6 · recusa %s e não muda nada', async (_caso, corpo) => {
    // Act
    const resposta = await trocar(corpo)

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: 'Configuração inválida. Confira os valores.' })
    expect(await lida()).toMatchObject(INICIAL)
  })

  it('o PUT com Origin de outro endereço responde 403 e não muda nada', async () => {
    // Act
    const resposta = await comoOperador(ambiente.app, cookie)
      .put(CAMINHO)
      .set('Host', 'painel.exemplo.test')
      .set('Origin', 'https://outro.exemplo.test')
      .send(COM_CARRO_NOVO)

    // Assert
    expect(resposta.status).toBe(403)
    const carro = await ambiente.prisma.tarifa.findUniqueOrThrow({ where: { veiculo: 'carro' } })
    expect(carro).toMatchObject(INICIAL.tarifas.carro)
  })

  it('CA-8 · o log registra a mudança, sem os valores', async () => {
    // Arrange
    ambiente.logs.length = 0

    // Act
    await trocar({ ...COM_CARRO_NOVO, minutosAteEntrega: 1234 })

    // Assert
    const linhas = ambiente.logs.filter((linha) => linha.includes('operador.configurou'))
    expect(linhas).toHaveLength(1)
    expect(linhas[0]).not.toMatch(/1234|EmCentavos|minutosAte/)
  })
})

describe('configuração sem a sessão do operador (e2e, SPEC-027)', () => {
  let ambiente: Ambiente

  beforeAll(async () => {
    ambiente = await subir()
    await restaurar(ambiente)
  })

  afterAll(() => ambiente.app.close())

  it('CA-7 · a leitura só com a chave de API responde 401', async () => {
    // Act
    const resposta = await chamar(ambiente.app).get(CAMINHO)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-7 · a mudança só com a chave de API responde 401 e não muda nada', async () => {
    // Act
    const resposta = await trocarComAChave(ambiente, COM_CARRO_NOVO)

    // Assert
    expect(resposta.status).toBe(401)
    const carro = await ambiente.prisma.tarifa.findUniqueOrThrow({ where: { veiculo: 'carro' } })
    expect(carro).toMatchObject(INICIAL.tarifas.carro)
  })

  it.each(['get', 'put'] as const)(
    'CA-7 · %s sem nenhuma credencial responde 401',
    async (metodo) => {
      // Act
      const resposta = await request(ambiente.app.getHttpServer())[metodo](CAMINHO)

      // Assert
      expect(resposta.status).toBe(401)
    },
  )
})
