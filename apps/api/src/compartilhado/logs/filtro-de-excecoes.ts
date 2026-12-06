import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import type { RespostaDeErro } from '@prato-cheio/contratos'
import type { Request, Response } from 'express'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

import { HEADER_DO_TRACE_ID, lerOuGerarTraceId } from './trace-id.js'

const MENSAGEM_DE_ERRO_INTERNO = 'Erro interno. Tente de novo em alguns minutos.'
const MENSAGEM_DE_ERRO_DO_CLIENTE = 'Não foi possível concluir a ação.'

const MENSAGENS_POR_STATUS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Dados inválidos.',
  [HttpStatus.UNAUTHORIZED]: 'Entre na sua conta para continuar.',
  [HttpStatus.FORBIDDEN]: 'Você não tem permissão para isso.',
  [HttpStatus.NOT_FOUND]: 'Não encontrado.',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Ação não permitida neste endereço.',
  [HttpStatus.CONFLICT]: 'A operação conflita com os dados atuais.',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'Os dados enviados passam do tamanho permitido.',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Dados inválidos.',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Muitas tentativas. Tente de novo em alguns minutos.',
}

const PARA_QUEM_USA = Symbol('paraQuemUsa')

// Lista branca: só a mensagem marcada aqui chega à tela. As que o Nest, o Express e os pipes criam
// vêm em inglês e podem trazer detalhe técnico ou parte do corpo enviado (JSON inválido, por exemplo)
export function paraQuemUsa<T extends HttpException>(excecao: T): T {
  Object.defineProperty(excecao, PARA_QUEM_USA, { value: true })
  return excecao
}

function mensagemDoErroDoCliente(excecao: HttpException): string {
  if (PARA_QUEM_USA in excecao) return excecao.message
  return MENSAGENS_POR_STATUS[excecao.getStatus()] ?? MENSAGEM_DE_ERRO_DO_CLIENTE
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
      // O Nest lê o corpo antes do middleware de log: o JSON inválido chega aqui sem trace id e sem
      // linha de log. Sem isto, o código mostrado a quem usa não levaria a nada
      traceId = lerOuGerarTraceId(undefined)
      resposta.setHeader(HEADER_DO_TRACE_ID, traceId)
      const rota = (requisicao.originalUrl ?? '').split('?')[0]
      this.logger.warn(
        { traceId, rota, metodo: requisicao.method, status },
        'Requisição recusada antes do registro',
      )
    }
    const ehErroDoCliente = excecao instanceof HttpException && status < 500
    if (!ehErroDoCliente) this.logger.error({ erro: excecao }, 'Erro não tratado')

    const corpo: RespostaDeErro = {
      status,
      mensagem: ehErroDoCliente ? mensagemDoErroDoCliente(excecao) : MENSAGEM_DE_ERRO_INTERNO,
      traceId,
    }
    resposta.status(status).json(corpo)
  }
}
