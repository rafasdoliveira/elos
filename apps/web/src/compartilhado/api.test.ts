import { CanceledError } from 'axios'
import { z } from 'zod'

import { cancelar, chamadasA, falharSemResposta, responder, rotear } from '@/testes/api-falsa'

import {
  buscar,
  definirAoTerminarSessao,
  enviar,
  enviarSemResposta,
  ErroDaApi,
  substituir,
} from './api'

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

describe('substituir', () => {
  it('envia o corpo em JSON pelo PUT e devolve a resposta validada', async () => {
    // Arrange
    const adaptador = responder({ status: 200, corpo: { ok: true } })

    // Act
    const resposta = await substituir('/necessidades/1', { quantidade: 80 }, schema)

    // Assert
    expect(resposta).toEqual({ ok: true })
    expect(adaptador).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'put',
        url: '/necessidades/1',
        data: JSON.stringify({ quantidade: 80 }),
      }),
    )
  })
})

describe('renovação da sessão num 401 (ADR-012)', () => {
  const sessao = z.object({ perfil: z.string() })
  const PERFIL = { corpo: { perfil: 'empresa' } }
  const NAO_AUTORIZADO = {
    status: 401,
    corpo: { status: 401, mensagem: 'Entre na sua conta para continuar.', traceId: TRACE_ID },
  }

  afterEach(() => {
    definirAoTerminarSessao(undefined)
  })

  it('CA-10 · renova a sessão e repete a chamada que recebeu 401', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [NAO_AUTORIZADO, PERFIL],
      'POST /auth/renovar': [PERFIL],
    })

    // Act
    const resposta = await buscar('/auth/sessao', sessao)

    // Assert
    expect(resposta).toEqual({ perfil: 'empresa' })
  })

  it('duas chamadas com 401 ao mesmo tempo fazem uma renovação só', async () => {
    // Arrange
    const adaptador = rotear({
      'GET /ofertas': [NAO_AUTORIZADO, NAO_AUTORIZADO, { corpo: { ok: true } }],
      'POST /auth/renovar': [PERFIL],
    })

    // Act
    await Promise.all([buscar('/ofertas', schema), buscar('/ofertas', schema)])

    // Assert
    expect(chamadasA(adaptador, 'POST /auth/renovar')).toBe(1)
  })

  it('CA-13 · com a renovação recusada, avisa que a sessão terminou e rejeita com o 401', async () => {
    // Arrange
    const aoTerminar = vi.fn()
    definirAoTerminarSessao(aoTerminar)
    rotear({ 'GET /ofertas': [NAO_AUTORIZADO], 'POST /auth/renovar': [NAO_AUTORIZADO] })

    // Act
    const erro = await buscar('/ofertas', schema).catch((e: unknown) => e)

    // Assert
    expect(aoTerminar).toHaveBeenCalledTimes(1)
    expect(erro).toMatchObject({ status: 401 })
  })

  it('CA-13 · tenta renovar uma vez só', async () => {
    // Arrange
    const adaptador = rotear({ 'GET /ofertas': [NAO_AUTORIZADO], 'POST /auth/renovar': [PERFIL] })

    // Act
    await buscar('/ofertas', schema).catch(() => undefined)

    // Assert
    expect(chamadasA(adaptador, 'POST /auth/renovar')).toBe(1)
    expect(chamadasA(adaptador, 'GET /ofertas')).toBe(2)
  })

  it('CA-3 · não renova quando o 401 é da senha errada no login', async () => {
    // Arrange
    const adaptador = rotear({ 'POST /auth/entrar': [NAO_AUTORIZADO] })

    // Act
    await enviar('/auth/entrar', {}, sessao).catch(() => undefined)

    // Assert
    expect(chamadasA(adaptador, 'POST /auth/renovar')).toBe(0)
  })

  it('sem sessão nenhuma, a consulta da sessão falha sem o aviso de sessão terminada', async () => {
    // Arrange
    const aoTerminar = vi.fn()
    definirAoTerminarSessao(aoTerminar)
    rotear({ 'GET /auth/sessao': [NAO_AUTORIZADO], 'POST /auth/renovar': [NAO_AUTORIZADO] })

    // Act
    const erro = await buscar('/auth/sessao', sessao).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(aoTerminar).not.toHaveBeenCalled()
  })
})

describe('renovação da sessão entre abas e falhas da renovação', () => {
  const NAO_AUTORIZADO = {
    status: 401,
    corpo: { status: 401, mensagem: 'Entre na sua conta para continuar.', traceId: TRACE_ID },
  }

  afterEach(() => {
    definirAoTerminarSessao(undefined)
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('renova dentro da trava do navegador, que vale para todas as abas do Elos', async () => {
    // Arrange
    const travas: string[] = []
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: (nome: string, acao: () => Promise<unknown>) => {
          travas.push(nome)
          return acao()
        },
      },
    })
    rotear({
      'GET /ofertas': [NAO_AUTORIZADO, { corpo: { ok: true } }],
      'POST /auth/renovar': [{ corpo: { perfil: 'empresa' } }],
    })

    // Act
    await buscar('/ofertas', schema)

    // Assert
    expect(travas).toEqual(['elos-renovacao-da-sessao'])
  })

  it('CA-13 · avisa uma vez só quando várias chamadas esperam a mesma renovação recusada', async () => {
    // Arrange
    const aoTerminar = vi.fn()
    definirAoTerminarSessao(aoTerminar)
    rotear({ 'GET /ofertas': [NAO_AUTORIZADO], 'POST /auth/renovar': [NAO_AUTORIZADO] })

    // Act
    await Promise.all([
      buscar('/ofertas', schema).catch(() => undefined),
      buscar('/ofertas', schema).catch(() => undefined),
    ])

    // Assert
    expect(aoTerminar).toHaveBeenCalledTimes(1)
  })

  it('não diz que a sessão terminou quando a renovação falha por falta de rede', async () => {
    // Arrange
    const aoTerminar = vi.fn()
    definirAoTerminarSessao(aoTerminar)
    rotear({
      'GET /ofertas': [NAO_AUTORIZADO],
      'POST /auth/renovar': [
        { status: 503, corpo: { status: 503, mensagem: 'Fora.', traceId: TRACE_ID } },
      ],
    })

    // Act
    const erro = await buscar('/ofertas', schema).catch((e: unknown) => e)

    // Assert
    expect(aoTerminar).not.toHaveBeenCalled()
    expect(erro).toMatchObject({ status: 401 })
  })
})

describe('enviarSemResposta', () => {
  it('envia o corpo e aceita a resposta 204 sem corpo', async () => {
    // Arrange
    const adaptador = responder({ status: 204 })

    // Act
    const resultado = await enviarSemResposta('/auth/sair', {})

    // Assert
    expect(resultado).toBeUndefined()
    expect(adaptador).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'post', url: '/auth/sair' }),
    )
  })
})
