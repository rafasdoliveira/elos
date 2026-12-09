import request from 'supertest'

import {
  type Ambiente,
  chamar,
  corpoDaCotacao,
  corpoDoPedido,
  cotar,
  limparBanco,
  pedir,
  subir,
} from './apoio.js'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'

describe('acesso e logs (e2e)', () => {
  let ambiente: Ambiente

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(async () => {
    await limparBanco(ambiente.prisma)
    ambiente.logs.length = 0
  })

  afterAll(() => ambiente.app.close())

  const ROTAS = [
    ['post', '/cotacoes'],
    ['post', '/pedidos'],
    ['get', '/pedidos/ENT-0000'],
    ['post', '/pedidos/ENT-0000/cancelamento'],
  ] as const

  it.each(ROTAS)('CA-18 · recusa %s %s sem a chave', async (metodo, caminho) => {
    // Act
    const resposta = await request(ambiente.app.getHttpServer())
      [metodo](caminho)
      .send(metodo === 'post' ? corpoDaCotacao() : undefined)

    // Assert
    expect(resposta.status).toBe(401)
    expect(resposta.body).toMatchObject({ mensagem: 'Chave de API inválida.' })
    expect(await ambiente.prisma.cotacao.count()).toBe(0)
  })

  it.each(['Bearer errada', `Basic ${process.env.SIMULADOR_CHAVE_DE_API}`])(
    'CA-18 · recusa o cabeçalho fora do combinado',
    async (cabecalho) => {
      // Act
      const resposta = await request(ambiente.app.getHttpServer())
        .post('/cotacoes')
        .set('Authorization', cabecalho)
        .send(corpoDaCotacao())

      // Assert
      expect(resposta.status).toBe(401)
      expect(await ambiente.prisma.cotacao.count()).toBe(0)
    },
  )

  it('CA-20 · registra o trace id recebido e o id do pedido', async () => {
    // Arrange
    const corpo = corpoDoPedido(await cotar(ambiente.app))

    // Act
    const resposta = await chamar(ambiente.app).post('/pedidos', corpo).set('X-Trace-Id', TRACE_ID)

    // Assert
    const linhas = ambiente.logs.map((linha) => JSON.parse(linha) as Record<string, unknown>)
    expect(resposta.headers['x-trace-id']).toBe(TRACE_ID)
    expect(linhas).toContainEqual(
      expect.objectContaining({
        traceId: TRACE_ID,
        pedidoId: (resposta.body as { id: string }).id,
        rota: '/pedidos',
        status: 201,
      }),
    )
  })

  it('CA-20 · registra a falha do cancelamento com o id do pedido e um trace id gerado', async () => {
    // Arrange
    const { id } = await pedir(ambiente.app)
    await ambiente.prisma.pedido.update({ where: { id }, data: { situacao: 'entregue' } })

    // Act
    await chamar(ambiente.app).post(`/pedidos/${id}/cancelamento`)

    // Assert
    const linhas = ambiente.logs.map((linha) => JSON.parse(linha) as Record<string, unknown>)
    expect(linhas).toContainEqual(
      expect.objectContaining({
        traceId: expect.stringMatching(/^[0-9a-f]{32}$/),
        pedidoId: id,
        status: 409,
      }),
    )
  })

  it('CA-20 · não registra endereço, contato, CEP nem a chave', async () => {
    // Arrange
    const { id } = await pedir(ambiente.app)

    // Act
    await Promise.all([
      chamar(ambiente.app).get(`/pedidos/${id}`),
      chamar(ambiente.app).get('/rota/60110-000'),
      chamar(ambiente.app).get('/pedidos/60110-000'),
      chamar(ambiente.app).post('/pedidos', { coleta: { endereco: 'Rua Exemplo' } }),
      chamar(ambiente.app).post(`/pedidos/${id}/cancelamento`),
    ])

    // Assert
    const texto = ambiente.logs.join('\n')
    expect(ambiente.logs.length).toBeGreaterThanOrEqual(7)
    expect(texto).not.toMatch(/Exemplo|90000-000|60110-?000|60115-?150/)
    expect(texto).not.toContain(process.env.SIMULADOR_CHAVE_DE_API)
  })
})
