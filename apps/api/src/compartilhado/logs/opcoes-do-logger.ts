import type { IncomingMessage, ServerResponse } from 'node:http'

import type { ConfigService } from '@nestjs/config'
import type { Params } from 'nestjs-pino'
import { stdSerializers, stdTimeFunctions } from 'pino'

import { HEADER_DO_TRACE_ID, lerOuGerarTraceId } from './trace-id.js'

type RequisicaoExpress = IncomingMessage & { originalUrl?: string; route?: { path?: unknown } }

// O padrão da rota (/ofertas/:id), e não o caminho real: parâmetros e query podem trazer CNPJ,
// e-mail ou código (ADR-014). Sem rota encontrada (404), vai o caminho sem a query.
function rotaDaRequisicao(requisicao: RequisicaoExpress): string {
  const padrao = requisicao.route?.path
  if (typeof padrao === 'string') return padrao
  return (requisicao.originalUrl ?? requisicao.url ?? '').split('?')[0]
}

// Os erros do Prisma repetem na mensagem os argumentos da consulta, com os valores (e-mail, CNPJ)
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
  resposta: ServerResponse,
  valores: { responseTime?: number },
) {
  return {
    rota: rotaDaRequisicao(requisicao),
    metodo: requisicao.method,
    status: resposta.statusCode,
    duracaoMs: valores.responseTime,
  }
}

export function opcoesDoLogger(config: ConfigService): Params {
  const ambienteDoNode = config.get<string>('NODE_ENV')
  return {
    pinoHttp: {
      level: ambienteDoNode === 'test' ? 'silent' : 'info',
      messageKey: 'mensagem',
      errorKey: 'erro',
      base: {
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
      // Os dois "quiet" fazem as linhas da requisição levarem só o traceId, e não o req inteiro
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
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          // Clientes HTTP (Resend, entregas) guardam a requisição no erro, com o token
          'erro.config.headers.authorization',
          'erro.config.headers.Authorization',
        ],
        remove: true,
      },
      // pino-pretty é dependência de desenvolvimento: fora do pnpm dev (NODE_ENV vazio ou development)
      // ele não existe, e a api cairia ao subir. No resto, o log sai em JSON
      transport:
        ambienteDoNode !== undefined && ambienteDoNode !== '' && ambienteDoNode !== 'development'
          ? undefined
          : {
              target: 'pino-pretty',
              options: {
                messageKey: 'mensagem',
                levelKey: 'nivel',
                ignore: 'ambiente,versao',
                singleLine: true,
              },
            },
    },
  }
}
