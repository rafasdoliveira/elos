import type { IncomingMessage, ServerResponse } from 'node:http'

import type { ConfigService } from '@nestjs/config'
import type { Options } from 'pino-http'

import { opcoesDoLogger, serializarErro } from './opcoes-do-logger.js'

function pinoHttpCom(variaveis: Record<string, string>): Options {
  const config = { get: vi.fn((chave: string) => variaveis[chave]) } as unknown as ConfigService
  return opcoesDoLogger(config).pinoHttp as Options
}

describe('opcoesDoLogger', () => {
  it('escreve ambiente e versão em toda linha de log', () => {
    // Act
    const opcoes = pinoHttpCom({ AMBIENTE: 'homologacao', VERSAO: 'sha-1a2b3c4' })

    // Assert
    expect(opcoes.base).toEqual({ ambiente: 'homologacao', versao: 'sha-1a2b3c4' })
  })

  it('usa "desenvolvimento" quando ambiente e versão não estão definidos', () => {
    // Act
    const opcoes = pinoHttpCom({})

    // Assert
    expect(opcoes.base).toEqual({ ambiente: 'desenvolvimento', versao: 'desenvolvimento' })
  })

  it('devolve o trace id no header X-Trace-Id da resposta', () => {
    // Arrange
    const opcoes = pinoHttpCom({})
    const requisicao = { headers: { 'x-trace-id': '4bf92f3577b34da6a3ce929d0e0e4736' } }
    const resposta = { setHeader: vi.fn() }

    // Act
    const id = opcoes.genReqId?.(
      requisicao as unknown as IncomingMessage,
      resposta as unknown as ServerResponse,
    )

    // Assert
    expect(id).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
    expect(resposta.setHeader).toHaveBeenCalledWith(
      'X-Trace-Id',
      '4bf92f3577b34da6a3ce929d0e0e4736',
    )
  })

  it('resume a requisição em rota, método, status e duração, sem query, headers nem corpo', () => {
    // Arrange
    const opcoes = pinoHttpCom({})
    const requisicao = {
      method: 'GET',
      originalUrl: '/cadastros?cnpj=12345678000199',
      headers: { cookie: 'sessao=segredo' },
    }
    const resposta = { statusCode: 200 }

    // Act
    const linha = opcoes.customSuccessObject?.(
      requisicao as unknown as IncomingMessage,
      resposta as unknown as ServerResponse,
      { responseTime: 12 },
    )

    // Assert
    expect(linha).toEqual({ rota: '/cadastros', metodo: 'GET', status: 200, duracaoMs: 12 })
  })

  it('registra a rota pelo padrão, sem os parâmetros do caminho', () => {
    // Arrange
    const opcoes = pinoHttpCom({})
    const requisicao = {
      method: 'GET',
      originalUrl: '/ofertas/8f3a2b',
      route: { path: '/ofertas/:id' },
    }

    // Act
    const linha = opcoes.customSuccessObject?.(
      requisicao as unknown as IncomingMessage,
      { statusCode: 200 } as unknown as ServerResponse,
      { responseTime: 5 },
    )

    // Assert
    expect(linha).toMatchObject({ rota: '/ofertas/:id' })
  })

  it('tira authorization, cookie e set-cookie caso algum header chegue ao log', () => {
    // Act
    const opcoes = pinoHttpCom({})

    // Assert
    expect(opcoes.redact).toMatchObject({
      paths: expect.arrayContaining([
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
      ]),
    })
  })

  it('fica em silêncio nos testes', () => {
    // Act
    const opcoes = pinoHttpCom({ NODE_ENV: 'test' })

    // Assert
    expect(opcoes.level).toBe('silent')
  })

  it('sai em JSON, sem o pino-pretty, em produção', () => {
    // Act
    const opcoes = pinoHttpCom({ NODE_ENV: 'production' })

    // Assert
    expect(opcoes.transport).toBeUndefined()
  })

  it('sai em JSON com um NODE_ENV desconhecido, porque o pino-pretty não está na imagem', () => {
    // Act
    const opcoes = pinoHttpCom({ NODE_ENV: 'staging' })

    // Assert
    expect(opcoes.transport).toBeUndefined()
  })

  it('usa o pino-pretty no desenvolvimento', () => {
    // Act
    const opcoes = pinoHttpCom({ NODE_ENV: 'development' })

    // Assert
    expect(opcoes.transport).toMatchObject({ target: 'pino-pretty' })
  })
})

describe('serializarErro', () => {
  it('guarda tipo, mensagem e pilha de um erro comum', () => {
    // Arrange
    const erro = new Error('connect ECONNREFUSED')

    // Act
    const serializado = serializarErro(erro)

    // Assert
    expect(serializado).toMatchObject({ type: 'Error', message: 'connect ECONNREFUSED' })
  })

  it('tira a mensagem e os dados dos erros do Prisma, que repetem os valores da consulta', () => {
    // Arrange
    const erro = Object.assign(
      new Error('Invalid `prisma.doador.create()` invocation: { email: "pessoa@exemplo.com" }'),
      { name: 'PrismaClientKnownRequestError', code: 'P2002', meta: { alvo: 'email' } },
    )

    // Act
    const serializado = serializarErro(erro)

    // Assert
    expect(JSON.stringify(serializado)).not.toContain('pessoa@exemplo.com')
    expect(serializado).toMatchObject({ type: 'PrismaClientKnownRequestError', code: 'P2002' })
  })
})
