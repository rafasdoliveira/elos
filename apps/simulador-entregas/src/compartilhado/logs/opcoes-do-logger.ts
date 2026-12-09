import type { IncomingMessage, ServerResponse } from 'node:http'

import type { ConfigService } from '@nestjs/config'
import { stdSerializers, stdTimeFunctions } from 'pino'
import type { Options } from 'pino-http'

import { HEADER_DO_TRACE_ID, lerOuGerarTraceId } from './trace-id.js'

type RequisicaoExpress = IncomingMessage & { route?: { path?: unknown } }
type RespostaExpress = ServerResponse & { locals?: { pedidoId?: string } }

// O padrão da rota, e não o caminho: um caminho qualquer poderia trazer um CEP ou um contato
function rotaDaRequisicao(requisicao: RequisicaoExpress): string {
  const padrao = requisicao.route?.path
  return typeof padrao === 'string' ? padrao : 'desconhecida'
}

// Os erros do Prisma repetem na mensagem os valores da consulta, com endereço e contato
export function serializarErro(erro: unknown): unknown {
  if (!(erro instanceof Error)) return erro
  if (!erro.name.startsWith('PrismaClient')) return stdSerializers.err(erro)
  return {
    type: erro.name,
    code: (erro as { code?: unknown }).code,
    stack: erro.stack
      ?.split('\n')
      .filter((linha) => linha.trimStart().startsWith('at '))
      .join('\n'),
  }
}

function resumoDaRequisicao(
  requisicao: IncomingMessage,
  resposta: RespostaExpress,
  valores: { responseTime?: number },
) {
  return {
    rota: rotaDaRequisicao(requisicao),
    metodo: requisicao.method,
    status: resposta.statusCode,
    duracaoMs: valores.responseTime,
    pedidoId: resposta.locals?.pedidoId,
  }
}

export function opcoesDoLogger(config: ConfigService): { pinoHttp: Options } {
  const ambienteDoNode = config.get<string>('NODE_ENV')
  return {
    pinoHttp: {
      level: ambienteDoNode === 'test' ? 'silent' : 'info',
      messageKey: 'mensagem',
      errorKey: 'erro',
      base: {
        servico: 'simulador-entregas',
        ambiente: config.get<string>('AMBIENTE') || 'desenvolvimento',
        versao: config.get<string>('VERSAO') || 'desenvolvimento',
      },
      formatters: { level: (nivel) => ({ nivel }) },
      serializers: { erro: serializarErro },
      timestamp: stdTimeFunctions.isoTime,
      genReqId: (requisicao, resposta) => {
        const traceId = lerOuGerarTraceId(requisicao.headers['x-trace-id'])
        resposta.setHeader(HEADER_DO_TRACE_ID, traceId)
        return traceId
      },
      // As linhas levam só o traceId, e não a requisição com a chave de API
      quietReqLogger: true,
      quietResLogger: true,
      customAttributeKeys: { reqId: 'traceId' },
      customSuccessObject: resumoDaRequisicao,
      customErrorObject: (requisicao, resposta, erro, valores) => ({
        ...resumoDaRequisicao(requisicao, resposta, valores),
        erro,
      }),
      customSuccessMessage: (requisicao, resposta) =>
        `${requisicao.method} ${rotaDaRequisicao(requisicao)} ${resposta.statusCode}`,
      customErrorMessage: (requisicao, resposta) =>
        `${requisicao.method} ${rotaDaRequisicao(requisicao)} ${resposta.statusCode}`,
      // pino-pretty é dependência de desenvolvimento
      transport:
        ambienteDoNode !== undefined && ambienteDoNode !== '' && ambienteDoNode !== 'development'
          ? undefined
          : {
              target: 'pino-pretty',
              options: { messageKey: 'mensagem', levelKey: 'nivel', singleLine: true },
            },
    },
  }
}
