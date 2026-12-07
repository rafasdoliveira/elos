import { z } from 'zod'

import { responder } from '@/testes/api-falsa'

import { buscar, enviar, ErroDaApi } from './api'
import { criarClienteDeConsultas, deveTentarDeNovo } from './consultas'

describe('deveTentarDeNovo', () => {
  it.each([
    ['sem rede', 0],
    ['erro 500', 500],
    ['erro 503', 503],
  ])('tenta de novo uma vez quando a falha é passageira (%s)', (_, status) => {
    // Arrange
    const erro = new ErroDaApi(status, 'Falhou.')

    // Act
    const tentar = deveTentarDeNovo(0, erro)

    // Assert
    expect(tentar).toBe(true)
  })

  it('não tenta pela segunda vez', () => {
    // Arrange
    const erro = new ErroDaApi(503, 'Falhou.')

    // Act
    const tentar = deveTentarDeNovo(1, erro)

    // Assert
    expect(tentar).toBe(false)
  })

  it.each([400, 401, 404, 409, 422])('não tenta de novo no erro %i', (status) => {
    // Arrange
    const erro = new ErroDaApi(status, 'Recusado.')

    // Act
    const tentar = deveTentarDeNovo(0, erro)

    // Assert
    expect(tentar).toBe(false)
  })

  it('não tenta de novo quando a resposta foge do contrato', () => {
    // Arrange
    const erro = new z.ZodError([])

    // Act
    const tentar = deveTentarDeNovo(0, erro)

    // Assert
    expect(tentar).toBe(false)
  })
})

// O QueryClient de produção, com o intervalo entre as tentativas zerado para o teste não esperar
function clienteSemEspera() {
  const cliente = criarClienteDeConsultas()
  const { queries } = cliente.getDefaultOptions()
  cliente.setDefaultOptions({
    ...cliente.getDefaultOptions(),
    queries: { ...queries, retryDelay: 0 },
  })
  return cliente
}

const schemaDoTeste = z.object({ ok: z.boolean() })

describe('criarClienteDeConsultas', () => {
  it('tenta a consulta de novo uma vez quando a api falha com 5xx', async () => {
    // Arrange
    const adaptador = responder({ status: 503 }, { corpo: { ok: true } })
    const cliente = clienteSemEspera()

    // Act
    const resposta = await cliente.fetchQuery({
      queryKey: ['teste'],
      queryFn: () => buscar('/teste', schemaDoTeste),
    })

    // Assert
    expect(resposta).toEqual({ ok: true })
    expect(adaptador).toHaveBeenCalledTimes(2)
  })

  it('não tenta a consulta de novo quando a api recusa com 4xx', async () => {
    // Arrange
    const adaptador = responder({ status: 404 })
    const cliente = clienteSemEspera()

    // Act
    const erro = await cliente
      .fetchQuery({ queryKey: ['teste'], queryFn: () => buscar('/teste', schemaDoTeste) })
      .catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(adaptador).toHaveBeenCalledTimes(1)
  })

  it('nunca repete um envio, nem quando a api falha com 5xx', async () => {
    // Arrange
    const adaptador = responder({ status: 503 })
    const cliente = clienteSemEspera()
    const envio = cliente
      .getMutationCache()
      .build(cliente, { mutationFn: () => enviar('/teste', {}, schemaDoTeste) })

    // Act
    const erro = await envio.execute(undefined).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(adaptador).toHaveBeenCalledTimes(1)
  })
})
