import {
  type ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common'
import type { PinoLogger } from 'nestjs-pino'

import { ErroDaApi } from './erro-da-api.js'
import { FiltroDeExcecoes } from './filtro-de-excecoes.js'

const TRACE = '4bf92f3577b34da6a3ce929d0e0e4736'

function montar(requisicao: object = { id: TRACE, headers: {}, method: 'POST' }) {
  const logger = { warn: vi.fn(), error: vi.fn() }
  const resposta = { status: vi.fn(), json: vi.fn(), setHeader: vi.fn() }
  resposta.status.mockReturnValue(resposta)
  const host = {
    switchToHttp: () => ({ getRequest: () => requisicao, getResponse: () => resposta }),
  } as unknown as ArgumentsHost
  const filtro = new FiltroDeExcecoes(logger as unknown as PinoLogger)
  return { filtro, host, resposta, logger }
}

describe('FiltroDeExcecoes', () => {
  it('responde o ErroDaApi com o status e a mensagem dele', () => {
    // Arrange
    const { filtro, host, resposta } = montar()

    // Act
    filtro.catch(new ErroDaApi(HttpStatus.CONFLICT, 'Cotação vencida.'), host)

    // Assert
    expect(resposta.status).toHaveBeenCalledWith(409)
    expect(resposta.json).toHaveBeenCalledWith({
      status: 409,
      mensagem: 'Cotação vencida.',
      traceId: TRACE,
    })
  })

  it.each([
    [new BadRequestException('detalhe técnico'), 'Dados inválidos.'],
    [new NotFoundException(), 'Não encontrado.'],
  ])('troca a mensagem da exceção do Nest pela do status', (excecao, mensagem) => {
    // Arrange
    const { filtro, host, resposta } = montar()

    // Act
    filtro.catch(excecao, host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith(expect.objectContaining({ mensagem }))
  })

  it('um status sem mensagem própria usa a mensagem genérica', () => {
    // Arrange
    const { filtro, host, resposta } = montar()

    // Act
    filtro.catch(new ForbiddenException('detalhe técnico'), host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith(
      expect.objectContaining({ status: 403, mensagem: 'Não foi possível concluir a ação.' }),
    )
  })

  it('erro inesperado responde 500 sem detalhe e vai ao log', () => {
    // Arrange
    const { filtro, host, resposta, logger } = montar()
    const erro = new Error('select * from entrega')

    // Act
    filtro.catch(erro, host)

    // Assert
    expect(resposta.json).toHaveBeenCalledWith({
      status: 500,
      mensagem: 'Erro interno. Tente de novo em alguns minutos.',
      traceId: TRACE,
    })
    expect(logger.error).toHaveBeenCalledWith({ erro }, 'Erro não tratado')
  })

  it('a requisição recusada antes do log ganha o trace id no cabeçalho', () => {
    // Arrange
    const { filtro, host, resposta, logger } = montar({
      headers: { 'x-trace-id': TRACE },
      method: 'POST',
    })

    // Act
    filtro.catch(new BadRequestException(), host)

    // Assert
    expect(resposta.setHeader).toHaveBeenCalledWith('X-Trace-Id', TRACE)
    expect(logger.warn).toHaveBeenCalled()
  })
})
