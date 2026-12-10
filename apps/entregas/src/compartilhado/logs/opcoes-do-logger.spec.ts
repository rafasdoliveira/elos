import type { IncomingMessage, ServerResponse } from 'node:http'

import type { ConfigService } from '@nestjs/config'
import type { Options } from 'pino-http'

import { opcoesDoLogger, serializarErro } from './opcoes-do-logger.js'

function pinoHttpCom(variaveis: Record<string, string>): Options {
  const config = { get: vi.fn((chave: string) => variaveis[chave]) } as unknown as ConfigService
  return opcoesDoLogger(config).pinoHttp
}

function resumo(opcoes: Options, requisicao: object, resposta: object) {
  return opcoes.customSuccessObject?.(requisicao as IncomingMessage, resposta as ServerResponse, {
    responseTime: 7,
  })
}

describe('opcoesDoLogger', () => {
  it('escreve o serviço, o ambiente e a versão em toda linha de log', () => {
    // Act
    const opcoes = pinoHttpCom({ AMBIENTE: 'homologacao', VERSAO: 'sha-1a2b3c4' })

    // Assert
    expect(opcoes.base).toEqual({
      servico: 'entregas',
      ambiente: 'homologacao',
      versao: 'sha-1a2b3c4',
    })
  })

  it('usa "desenvolvimento" quando ambiente e versão não estão definidos', () => {
    // Act
    const opcoes = pinoHttpCom({})

    // Assert
    expect(opcoes.base).toMatchObject({ ambiente: 'desenvolvimento', versao: 'desenvolvimento' })
  })

  it('devolve o trace id no header X-Trace-Id da resposta', () => {
    // Arrange
    const opcoes = pinoHttpCom({})
    const resposta = { setHeader: vi.fn() }

    // Act
    const id = opcoes.genReqId?.(
      {
        headers: { 'x-trace-id': '4bf92f3577b34da6a3ce929d0e0e4736' },
      } as unknown as IncomingMessage,
      resposta as unknown as ServerResponse,
    )

    // Assert
    expect(id).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
    expect(resposta.setHeader).toHaveBeenCalledWith('X-Trace-Id', id)
  })

  it('resume a requisição pelo padrão da rota, com o pedido, sem o caminho real', () => {
    // Arrange
    const opcoes = pinoHttpCom({})

    // Act
    const linha = resumo(
      opcoes,
      { method: 'GET', url: '/entregas/60110000', route: { path: '/entregas/:referencia' } },
      { statusCode: 200, locals: { pedidoId: 'ENT-K7Q2' } },
    )

    // Assert
    expect(linha).toEqual({
      rota: '/entregas/:referencia',
      metodo: 'GET',
      status: 200,
      duracaoMs: 7,
      pedidoId: 'ENT-K7Q2',
    })
  })

  it('sem rota encontrada, registra a rota como desconhecida', () => {
    // Arrange
    const opcoes = pinoHttpCom({})

    // Act
    const linha = resumo(opcoes, { method: 'GET', url: '/rua-exemplo' }, { statusCode: 404 })

    // Assert
    expect(linha).toMatchObject({ rota: 'desconhecida' })
  })

  it('o erro leva o resumo da requisição e o erro', () => {
    // Arrange
    const opcoes = pinoHttpCom({})
    const erro = new Error('falhou')

    // Act
    const linha = opcoes.customErrorObject?.(
      { method: 'POST', route: { path: '/entregas' } } as unknown as IncomingMessage,
      { statusCode: 500 } as unknown as ServerResponse,
      erro,
      { responseTime: 3 },
    )

    // Assert
    expect(linha).toMatchObject({ rota: '/entregas', status: 500, erro })
  })

  it('a linha de sucesso diz o método, a rota e o status', () => {
    // Arrange
    const opcoes = pinoHttpCom({})

    // Act
    const mensagem = opcoes.customSuccessMessage?.(
      { method: 'POST', route: { path: '/entregas' } } as unknown as IncomingMessage,
      { statusCode: 200 } as unknown as ServerResponse,
      1,
    )

    // Assert
    expect(mensagem).toBe('POST /entregas 200')
  })

  it('a linha de erro diz o método, a rota e o status', () => {
    // Arrange
    const opcoes = pinoHttpCom({})

    // Act
    const mensagem = opcoes.customErrorMessage?.(
      { method: 'POST', route: { path: '/entregas' } } as unknown as IncomingMessage,
      { statusCode: 500 } as unknown as ServerResponse,
      new Error('falhou'),
    )

    // Assert
    expect(mensagem).toBe('POST /entregas 500')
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

  it('usa o pino-pretty no desenvolvimento', () => {
    // Act
    const opcoes = pinoHttpCom({ NODE_ENV: 'development' })

    // Assert
    expect(opcoes.transport).toMatchObject({ target: 'pino-pretty' })
  })

  it('o nível do log sai com o nome em português', () => {
    // Arrange
    const opcoes = pinoHttpCom({})

    // Act
    const nivel = opcoes.formatters?.level?.('info', 30)

    // Assert
    expect(nivel).toEqual({ nivel: 'info' })
  })
})

describe('serializarErro', () => {
  it('guarda tipo, mensagem e pilha de um erro comum', () => {
    // Act
    const serializado = serializarErro(new Error('connect ECONNREFUSED'))

    // Assert
    expect(serializado).toMatchObject({ type: 'Error', message: 'connect ECONNREFUSED' })
  })

  it('tira a mensagem dos erros do Prisma, que repetem o endereço e o contato da consulta', () => {
    // Arrange
    const erro = Object.assign(new Error('Invalid invocation: { endereco: "Rua Exemplo, 120" }'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
    })

    // Act
    const serializado = serializarErro(erro)

    // Assert
    expect(JSON.stringify(serializado)).not.toContain('Rua Exemplo')
    expect(serializado).toMatchObject({ type: 'PrismaClientKnownRequestError', code: 'P2002' })
  })

  it('devolve como está o que não é erro', () => {
    // Act
    const serializado = serializarErro('texto')

    // Assert
    expect(serializado).toBe('texto')
  })
})
