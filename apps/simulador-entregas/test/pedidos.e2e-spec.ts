import { randomUUID } from 'node:crypto'

import { type Ambiente, chamar, corpoDoPedido, cotar, limparBanco, pedir, subir } from './apoio.js'

describe('pedidos (e2e)', () => {
  let ambiente: Ambiente

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(() => limparBanco(ambiente.prisma))

  afterAll(() => ambiente.app.close())

  describe('POST /pedidos', () => {
    it('CA-5 · cria o pedido com os dados da cotação', async () => {
      // Arrange
      const corpo = corpoDoPedido(await cotar(ambiente.app))

      // Act
      const resposta = await chamar(ambiente.app).post('/pedidos', corpo)

      // Assert
      expect(resposta.status).toBe(201)
      expect(resposta.body).toEqual({
        id: expect.stringMatching(/^ENT-[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/),
        referencia: corpo.referencia,
        veiculo: 'carro',
        distanciaEmKm: 6.7,
        valorEmCentavos: 3257,
        situacao: 'recebido',
        historico: [{ situacao: 'recebido', em: expect.any(String) }],
      })
    })

    it('CA-6 · devolve o mesmo pedido para a referência repetida', async () => {
      // Arrange
      const corpo = corpoDoPedido(await cotar(ambiente.app))
      const primeira = await chamar(ambiente.app).post('/pedidos', corpo)

      // Act
      const segunda = await chamar(ambiente.app).post('/pedidos', corpo)

      // Assert
      expect(segunda.status).toBe(200)
      expect(segunda.body).toEqual(primeira.body)
      expect(await ambiente.prisma.pedido.count()).toBe(1)
    })

    it('CA-6 · cria um pedido só quando a mesma referência chega ao mesmo tempo', async () => {
      // Arrange
      const corpo = corpoDoPedido(await cotar(ambiente.app))
      const { post } = chamar(ambiente.app)

      // Act
      const respostas = await Promise.all([1, 2, 3].map(() => post('/pedidos', corpo)))

      // Assert
      expect(respostas.map(({ status }) => status).sort((a, b) => a - b)).toEqual([200, 200, 201])
      expect(await ambiente.prisma.pedido.count()).toBe(1)
    })

    it('CA-7 · recusa a cotação vencida', async () => {
      // Arrange
      const cotacao = await cotar(ambiente.app)
      await ambiente.prisma.cotacao.update({
        where: { id: cotacao },
        data: { validaAte: new Date(Date.now() - 1000) },
      })

      // Act
      const resposta = await chamar(ambiente.app).post('/pedidos', corpoDoPedido(cotacao))

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({ mensagem: 'Cotação vencida. Peça uma nova cotação.' })
    })

    it('CA-7 · recusa a cotação que não existe', async () => {
      // Act
      const resposta = await chamar(ambiente.app).post('/pedidos', corpoDoPedido(randomUUID()))

      // Assert
      expect(resposta.status).toBe(404)
      expect(resposta.body).toMatchObject({ mensagem: 'Cotação não encontrada.' })
    })

    it.each(['coleta', 'entrega'] as const)(
      'CA-8 · recusa o CEP de %s diferente do cotado',
      async (ponto) => {
        // Arrange
        const corpo = corpoDoPedido(await cotar(ambiente.app))
        corpo[ponto].cep = '01001-000'

        // Act
        const resposta = await chamar(ambiente.app).post('/pedidos', corpo)

        // Assert
        expect(resposta.status).toBe(422)
        expect(resposta.body).toMatchObject({ mensagem: 'Os CEPs não são os da cotação.' })
      },
    )

    it.each([
      ['razaoSocial', { razaoSocial: 'Padaria Exemplo' }],
      ['cnpj', { cnpj: '00000000000191' }],
      ['ponto sem endereço nem contato', { coleta: { cep: '60110-000' } }],
    ])('CA-9 · recusa o pedido com %s sem gravar nada', async (_caso, dados) => {
      // Arrange
      const corpo = { ...corpoDoPedido(await cotar(ambiente.app)), ...dados }

      // Act
      const resposta = await chamar(ambiente.app).post('/pedidos', corpo)

      // Assert
      expect(resposta.status).toBe(400)
      expect(resposta.body).toMatchObject({ mensagem: 'Dados do pedido inválidos.' })
      expect(await ambiente.prisma.pedido.count()).toBe(0)
    })
  })

  describe('GET /pedidos/:id', () => {
    it('CA-10 · traz a situação e o histórico, sem endereço nem contato', async () => {
      // Arrange
      const pedido = await pedir(ambiente.app)

      // Act
      const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)

      // Assert
      expect(resposta.status).toBe(200)
      expect(resposta.body).toEqual(pedido)
      // Os CEPs inteiros: só "601" aparece por acaso no UUID da referência
      expect(resposta.text).not.toMatch(/Exemplo|90000|60110|60115/)
    })

    it('CA-10 · responde 404 para o pedido que não existe', async () => {
      // Act
      const resposta = await chamar(ambiente.app).get('/pedidos/ENT-0000')

      // Assert
      expect(resposta.status).toBe(404)
      expect(resposta.body).toMatchObject({ mensagem: 'Pedido não encontrado.' })
    })
  })

  describe('POST /pedidos/:id/cancelamento', () => {
    it.each(['recebido', 'entregador-designado'])(
      'CA-11 · cancela o pedido em %s',
      async (situacao) => {
        // Arrange
        const pedido = await pedir(ambiente.app)
        await ambiente.prisma.pedido.update({ where: { id: pedido.id }, data: { situacao } })

        // Act
        const resposta = await chamar(ambiente.app).post(`/pedidos/${pedido.id}/cancelamento`)

        // Assert
        expect(resposta.status).toBe(200)
        expect(resposta.body).toMatchObject({
          situacao: 'cancelado',
          motivoDoCancelamento: 'cliente',
          historico: [{ situacao: 'recebido' }, { situacao: 'cancelado' }],
        })
      },
    )

    it.each(['coletado', 'a-caminho-da-entrega', 'entregue', 'sem-entregador', 'cancelado'])(
      'CA-12 · não cancela o pedido em %s',
      async (situacao) => {
        // Arrange
        const pedido = await pedir(ambiente.app)
        await ambiente.prisma.pedido.update({ where: { id: pedido.id }, data: { situacao } })

        // Act
        const resposta = await chamar(ambiente.app).post(`/pedidos/${pedido.id}/cancelamento`)

        // Assert
        expect(resposta.status).toBe(409)
        expect(resposta.body).toMatchObject({
          mensagem: 'Este pedido não pode mais ser cancelado.',
        })
      },
    )

    it('CA-10 · responde 404 ao cancelar o pedido que não existe', async () => {
      // Act
      const resposta = await chamar(ambiente.app).post('/pedidos/ENT-0000/cancelamento')

      // Assert
      expect(resposta.status).toBe(404)
      expect(resposta.body).toMatchObject({ mensagem: 'Pedido não encontrado.' })
    })
  })
})
