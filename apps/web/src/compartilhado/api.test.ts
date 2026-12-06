import { z } from 'zod'

import { buscar, ErroDaApi } from './api'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const schema = z.object({ ok: z.boolean() })

function responder(resposta: Response) {
  const fetchFalso = vi.fn(() => Promise.resolve(resposta))
  vi.stubGlobal('fetch', fetchFalso)
  return fetchFalso
}

describe('buscar', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('chama a api pelo caminho /api do mesmo domínio', async () => {
    // Arrange
    const fetchFalso = responder(new Response(JSON.stringify({ ok: true })))

    // Act
    await buscar('/saude', schema)

    // Assert
    expect(fetchFalso).toHaveBeenCalledWith('/api/saude')
  })

  it('rejeita com a mensagem e o trace id do corpo de erro da api', async () => {
    // Arrange
    const corpo = { status: 404, mensagem: 'Não encontrado.', traceId: TRACE_ID }
    responder(new Response(JSON.stringify(corpo), { status: 404 }))

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(erro).toMatchObject({ status: 404, message: 'Não encontrado.', traceId: TRACE_ID })
  })

  it('usa o trace id do header quando o corpo do erro foge do contrato', async () => {
    // Arrange
    responder(
      new Response('<html>Bad Gateway</html>', {
        status: 502,
        headers: { 'X-Trace-Id': TRACE_ID },
      }),
    )

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toMatchObject({
      status: 502,
      message: 'Não foi possível falar com o serviço agora.',
      traceId: TRACE_ID,
    })
  })

  it('não inventa trace id quando a resposta não traz nenhum', async () => {
    // Arrange
    responder(new Response('', { status: 503 }))

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(erro).toMatchObject({ status: 503, traceId: undefined })
  })
})
