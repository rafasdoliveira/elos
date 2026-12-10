import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import type { RespostaDeErro } from '@elos/contratos'
import type { Request, Response } from 'express'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

import { HEADER_DO_TRACE_ID, lerOuGerarTraceId } from '../logs/trace-id.js'
import { ErroDaApi } from './erro-da-api.js'

const MENSAGENS_POR_STATUS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Dados inválidos.',
  [HttpStatus.NOT_FOUND]: 'Não encontrado.',
  [HttpStatus.UNAUTHORIZED]: 'Entre de novo para continuar.',
  [HttpStatus.FORBIDDEN]: 'Ação não permitida.',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Muitas tentativas. Tente de novo em alguns minutos.',
}

function mensagemDoErro(excecao: unknown, status: number): string {
  if (excecao instanceof ErroDaApi) return excecao.message
  if (status >= 500) return 'Erro interno. Tente de novo em alguns minutos.'
  return MENSAGENS_POR_STATUS[status] ?? 'Não foi possível concluir a ação.'
}

@Catch()
export class FiltroDeExcecoes implements ExceptionFilter {
  constructor(@InjectPinoLogger(FiltroDeExcecoes.name) private readonly logger: PinoLogger) {}

  catch(excecao: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp()
    const requisicao = http.getRequest<Request & { id?: unknown }>()
    const resposta = http.getResponse<Response>()
    const status =
      excecao instanceof HttpException ? excecao.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR

    let traceId = requisicao.id
    if (typeof traceId !== 'string') {
      // O Nest lê o corpo antes do middleware de log: o JSON inválido chega aqui sem trace id
      traceId = lerOuGerarTraceId(requisicao.headers['x-trace-id'])
      resposta.setHeader(HEADER_DO_TRACE_ID, traceId)
      this.logger.warn(
        { traceId, metodo: requisicao.method, status },
        'Requisição recusada antes do registro',
      )
    }
    if (status >= 500) this.logger.error({ erro: excecao }, 'Erro não tratado')

    const corpo: RespostaDeErro = { status, mensagem: mensagemDoErro(excecao, status), traceId }
    resposta.status(status).json(corpo)
  }
}
