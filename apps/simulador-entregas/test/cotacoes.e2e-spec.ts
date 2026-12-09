import {
  type Ambiente,
  chamar,
  COLETA,
  corpoDaCotacao,
  ENTREGA,
  limparBanco,
  subir,
} from './apoio.js'

const QUINZE_MINUTOS = 15 * 60 * 1000

describe('POST /cotacoes (e2e)', () => {
  let ambiente: Ambiente

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(() => limparBanco(ambiente.prisma))

  afterAll(() => ambiente.app.close())

  it('CA-1 · cota o carro pela tarifa e pela distância, com validade de 15 minutos', async () => {
    // Arrange
    const antes = Date.now()

    // Act
    const resposta = await chamar(ambiente.app).post('/cotacoes', corpoDaCotacao())

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toEqual({
      id: expect.any(String),
      veiculo: 'carro',
      distanciaEmKm: 6.7,
      valorEmCentavos: 3257,
      prazoEmMinutos: 70,
      validaAte: expect.any(String),
    })
    const validade = Date.parse((resposta.body as { validaAte: string }).validaAte)
    expect(validade).toBeGreaterThanOrEqual(antes + QUINZE_MINUTOS)
    expect(validade).toBeLessThanOrEqual(Date.now() + QUINZE_MINUTOS)
  })

  it('CA-2 · cota a moto com a tarifa e o prazo dela', async () => {
    // Act
    const resposta = await chamar(ambiente.app).post(
      '/cotacoes',
      corpoDaCotacao({ veiculo: 'moto' }),
    )

    // Assert
    expect(resposta.body).toMatchObject({ valorEmCentavos: 1417, prazoEmMinutos: 40 })
  })

  it('CA-3 · dá 1,6 km para o mesmo CEP com e sem hífen', async () => {
    // Act
    const resposta = await chamar(ambiente.app).post(
      '/cotacoes',
      corpoDaCotacao({ entrega: { cep: '60110000' } }),
    )

    // Assert
    expect(resposta.body).toMatchObject({ distanciaEmKm: 1.6 })
  })

  it('CA-3 · cobra o mesmo com os CEPs trocados', async () => {
    // Act
    const resposta = await chamar(ambiente.app).post(
      '/cotacoes',
      corpoDaCotacao({ coleta: { cep: ENTREGA }, entrega: { cep: COLETA } }),
    )

    // Assert
    expect(resposta.body).toMatchObject({ distanciaEmKm: 6.7, valorEmCentavos: 3257 })
  })

  it.each([
    ['CEP sem 8 dígitos', { coleta: { cep: '6011' } }],
    ['veículo desconhecido', { veiculo: 'caminhao' }],
  ])('CA-4 · recusa %s sem gravar nada', async (_caso, dados) => {
    // Act
    const resposta = await chamar(ambiente.app).post('/cotacoes', corpoDaCotacao(dados))

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ status: 400, mensagem: 'Dados da cotação inválidos.' })
    expect(await ambiente.prisma.cotacao.count()).toBe(0)
  })
})
