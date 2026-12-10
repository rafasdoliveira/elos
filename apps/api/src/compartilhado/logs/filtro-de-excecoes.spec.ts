import {
  BadRequestException,
  HttpException,
  NotFoundException,
  ParseIntPipe,
  type ArgumentsHost,
} from '@nestjs/common'
import type { PinoLogger } from 'nestjs-pino'

import { FiltroDeExcecoes, paraQuemUsa } from './filtro-de-excecoes.js'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'

function cenario(requisicao: object = { id: TRACE_ID }) {
  const resposta = { status: vi.fn().mockReturnThis(), json: vi.fn(), setHeader: vi.fn() }
  const host = {
    switchToHttp: () => ({ getRequest: () => requisicao, getResponse: () => resposta }),
  } as unknown as ArgumentsHost
  const logger = { error: vi.fn(), warn: vi.fn() }
  return { filtro: new FiltroDeExcecoes(logger as unknown as PinoLogger), host, resposta, logger }
}

describe('FiltroDeExcecoes', () => {
  it('responde o erro 4xx com a mensagem marcada para quem usa e o trace id', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(paraQuemUsa(new NotFoundException('Cadastro não encontrado.')), host)

    // Assert
    expect(resposta.status).toHaveBeenCalledWith(404)
    expect(resposta.json).toHaveBeenCalledWith({
      status: 404,
      mensagem: 'Cadastro não encontrado.',
      traceId: TRACE_ID,
    })
  })

  it('não mostra a mensagem que não foi marcada para quem usa', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(new NotFoundException('Cadastro não encontrado.'), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 404,
      mensagem: 'Não encontrado.',
      traceId: TRACE_ID,
    })
  })

  it('não devolve o trecho do corpo que vem na mensagem do JSON inválido', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()
    const erroDoParser = new SyntaxError(`Unexpected token 'a', "{"senha": a..." is not valid JSON`)

    // Act
    filtro.catch(new BadRequestException(erroDoParser.message, { cause: erroDoParser }), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 400,
      mensagem: 'Dados inválidos.',
      traceId: TRACE_ID,
    })
  })

  it('não devolve a mensagem em inglês dos pipes do Nest', async () => {
    // Arrange
    const { filtro, host, resposta } = cenario()
    const erroDoPipe = await new ParseIntPipe()
      .transform('abc', { type: 'param' })
      .catch((e: unknown) => e as HttpException)

    // Act
    filtro.catch(erroDoPipe, host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 400,
      mensagem: 'Dados inválidos.',
      traceId: TRACE_ID,
    })
  })

  it('responde o corpo grande demais com mensagem em português', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(new HttpException('request entity too large', 413), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 413,
      mensagem: 'Os dados enviados passam do tamanho permitido.',
      traceId: TRACE_ID,
    })
  })

  it('troca a mensagem padrão do Nest, que revela a rota, por uma em português', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(new NotFoundException('Cannot GET /interno/rota'), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 404,
      mensagem: 'Não encontrado.',
      traceId: TRACE_ID,
    })
  })

  it('troca a mensagem em inglês da exceção criada sem texto', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(new NotFoundException(), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 404,
      mensagem: 'Não encontrado.',
      traceId: TRACE_ID,
    })
  })

  it('não repassa a lista de detalhes da validação', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(new BadRequestException(['cnpj: expected string, received number']), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 400,
      mensagem: 'Dados inválidos.',
      traceId: TRACE_ID,
    })
  })

  it('responde 500 com mensagem genérica, sem o erro original', () => {
    // Arrange
    const { filtro, host, resposta } = cenario()

    // Act
    filtro.catch(new Error('falha ao conectar em 10.0.0.5:5432'), host)

    // Assert
    expect(resposta.status).toHaveBeenCalledWith(500)
    expect(resposta.json).toHaveBeenCalledWith({
      status: 500,
      mensagem: 'Erro interno. Tente de novo em alguns minutos.',
      traceId: TRACE_ID,
    })
  })

  it('registra no log o erro 500 com o erro original', () => {
    // Arrange
    const { filtro, host, logger } = cenario()
    const erro = new Error('falha ao conectar em 10.0.0.5:5432')

    // Act
    filtro.catch(erro, host)

    // Assert
    expect(logger.error).toHaveBeenCalledWith({ erro }, 'Erro não tratado')
  })

  it('não registra erro no log para respostas 4xx', () => {
    // Arrange
    const { filtro, host, logger } = cenario()

    // Act
    filtro.catch(new NotFoundException('Cadastro não encontrado.'), host)

    // Assert
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('gera o trace id, devolve no header e registra quando o erro vem antes do middleware de log', () => {
    // Arrange
    const { filtro, host, resposta, logger } = cenario({
      method: 'POST',
      originalUrl: '/saude?x=1',
    })

    // Act
    filtro.catch(new BadRequestException('Unexpected token'), host)

    // Assert
    const traceId = vi.mocked(resposta.json).mock.calls[0][0].traceId
    expect(traceId).toMatch(/^[0-9a-f]{32}$/)
    expect(resposta.setHeader).toHaveBeenCalledWith('X-Trace-Id', traceId)
    expect(logger.warn).toHaveBeenCalledWith(
      { traceId, rota: '/saude', metodo: 'POST', status: 400 },
      'Requisição recusada antes do registro',
    )
  })
})
