import { CanceledError } from 'axios'
import { z } from 'zod'

import { cancelar, falharSemResposta, responder } from '@/testes/api-falsa'

import { buscar, enviar, ErroDaApi } from './api'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const schema = z.object({ ok: z.boolean() })

describe('buscar', () => {
  it('chama a api pelo caminho /api do mesmo domínio, com o cookie de sessão', async () => {
    // Arrange
    const adaptador = responder({ corpo: { ok: true } })

    // Act
    await buscar('/saude', schema)

    // Assert
    expect(adaptador).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'get',
        baseURL: '/api',
        url: '/saude',
        withCredentials: true,
      }),
    )
  })

  it('devolve a resposta validada pelo schema', async () => {
    // Arrange
    responder({ corpo: { ok: true } })

    // Act
    const resposta = await buscar('/saude', schema)

    // Assert
    expect(resposta).toEqual({ ok: true })
  })

  it('rejeita a resposta que foge do contrato', async () => {
    // Arrange
    responder({ corpo: { ok: 'talvez' } })

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(z.ZodError)
  })

  it('repassa o sinal de cancelamento para a requisição', async () => {
    // Arrange
    const adaptador = responder({ corpo: { ok: true } })
    const { signal } = new AbortController()

    // Act
    await buscar('/saude', schema, { signal })

    // Assert
    expect(adaptador).toHaveBeenCalledWith(expect.objectContaining({ signal }))
  })

  it('rejeita com a mensagem e o trace id do corpo de erro da api', async () => {
    // Arrange
    responder({
      status: 404,
      corpo: { status: 404, mensagem: 'Não encontrado.', traceId: TRACE_ID },
    })

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(erro).toMatchObject({ status: 404, message: 'Não encontrado.', traceId: TRACE_ID })
  })

  it('usa o trace id do header quando o corpo do erro foge do contrato', async () => {
    // Arrange
    responder({
      status: 502,
      corpo: '<html>Bad Gateway</html>',
      headers: { 'x-trace-id': TRACE_ID },
    })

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
    responder({ status: 503 })

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(erro).toMatchObject({ status: 503, traceId: undefined })
  })

  it('rejeita com status 0 quando a resposta nem chega', async () => {
    // Arrange
    falharSemResposta()

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(erro).toMatchObject({
      status: 0,
      message: 'Não foi possível falar com o serviço agora.',
    })
  })
})

describe('buscar cancelado', () => {
  it('rejeita com o próprio cancelamento, sem virar erro da api', async () => {
    // Arrange
    cancelar()

    // Act
    const erro = await buscar('/saude', schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(CanceledError)
    expect(erro).not.toBeInstanceOf(ErroDaApi)
  })
})

describe('enviar', () => {
  it('envia o corpo em JSON pelo POST e devolve a resposta validada', async () => {
    // Arrange
    const adaptador = responder({ status: 201, corpo: { ok: true } })

    // Act
    const resposta = await enviar('/doadores', { nome: 'Padaria Fictícia' }, schema)

    // Assert
    expect(resposta).toEqual({ ok: true })
    expect(adaptador).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'post',
        url: '/doadores',
        data: JSON.stringify({ nome: 'Padaria Fictícia' }),
      }),
    )
  })

  it('rejeita com o ErroDaApi quando a api recusa o envio', async () => {
    // Arrange
    responder({
      status: 409,
      corpo: { status: 409, mensagem: 'Este CNPJ já tem cadastro.', traceId: TRACE_ID },
    })

    // Act
    const erro = await enviar('/doadores', {}, schema).catch((e: unknown) => e)

    // Assert
    expect(erro).toMatchObject({ status: 409, message: 'Este CNPJ já tem cadastro.' })
  })
})
