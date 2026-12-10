import { createHmac, randomBytes } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  CABECALHO_DA_ASSINATURA,
  CABECALHO_DO_TIMESTAMP,
  MENSAGEM_DO_SEGREDO_DO_WEBHOOK,
  PREFIXO_DA_ASSINATURA,
  TAMANHO_MINIMO_DO_SEGREDO_DO_WEBHOOK,
  eventoDoPedidoDeEntrega,
} from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import { HEADER_DO_TRACE_ID } from '../../compartilhado/logs/trace-id.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { urlDoWebhook } from '../../compartilhado/url-do-webhook.js'
import type { Prisma } from '../../generated/prisma/client.js'

const MINUTO = 60 * 1000
// Depois da tentativa N sem 2xx, a próxima sai INTERVALOS[N - 1] minutos depois; daí, a cada hora
const INTERVALOS_EM_MINUTOS = [1, 2, 4, 8, 16, 30]
const INTERVALO_FINAL_EM_MINUTOS = 60
const DESISTE_DEPOIS_DE = 24 * 60 * MINUTO
const TEMPO_LIMITE_MS = 10_000

const COM_TENTATIVAS = {
  pedido: { select: { referencia: true } },
  tentativas: { orderBy: { numero: 'asc' } },
} satisfies Prisma.EventoDoWebhookInclude

type Evento = Prisma.EventoDoWebhookGetPayload<{ include: typeof COM_TENTATIVAS }>

export function assinar(segredo: string, timestamp: string, corpo: string): string {
  return `${PREFIXO_DA_ASSINATURA}${createHmac('sha256', segredo).update(`${timestamp}.${corpo}`).digest('hex')}`
}

// Avisa o serviço de entregas de cada mudança de situação, com assinatura, e tenta de novo até 24
// horas sem resposta 2xx (SPEC-023, ADR-022). Os eventos ficam no banco: sobrevivem a um reinício
@Injectable()
export class WebhooksService {
  private readonly segredo: string
  private readonly url: URL

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    const segredo = config.get<string>('SIMULADOR_SEGREDO_DO_WEBHOOK') ?? ''
    if (segredo.length < TAMANHO_MINIMO_DO_SEGREDO_DO_WEBHOOK) {
      throw new Error(MENSAGEM_DO_SEGREDO_DO_WEBHOOK)
    }
    this.segredo = segredo
    this.url = urlDoWebhook(config)
    this.logger.setContext(WebhooksService.name)
  }

  async rodada(agora: Date): Promise<void> {
    const devidos = await this.prisma.eventoDoWebhook.findMany({
      where: { envio: 'pendente', proximaEm: { lte: agora } },
      orderBy: { em: 'asc' },
      include: COM_TENTATIVAS,
    })
    const inicio = performance.now()
    for (const evento of devidos) {
      // A assinatura leva a hora do envio, e não a do começo da rodada: depois de alguns envios sem
      // resposta em 10 segundos, o evento sairia fora da janela de 5 minutos do serviço de entregas
      const assinadoEm = new Date(agora.getTime() + (performance.now() - inicio))
      try {
        await this.enviar(evento, agora, assinadoEm)
      } catch (erro) {
        // Um evento com erro não segura os outros; a próxima rodada tenta de novo
        this.logger.warn({ erro, pedidoId: evento.pedidoId }, 'Evento não enviado nesta rodada')
      }
    }
  }

  private async enviar(evento: Evento, agora: Date, assinadoEm: Date): Promise<void> {
    const dados = { pedidoId: evento.pedidoId, situacao: evento.situacao }
    // O reenvio pelo painel recomeça a contagem das 24 horas (SPEC-024)
    const desde = evento.tentativasDesde ?? evento.tentativas[0]?.em
    if (desde && agora.getTime() - desde.getTime() >= DESISTE_DEPOIS_DE) {
      await this.prisma.eventoDoWebhook.update({
        where: { id: evento.id },
        data: { envio: 'esgotado', proximaEm: null },
      })
      this.logger.warn({ acao: 'webhook.esgotado', ...dados }, 'webhook.esgotado')
      return
    }

    const numero = evento.tentativas.length + 1
    const corpo = JSON.stringify(
      eventoDoPedidoDeEntrega.parse({
        id: evento.id,
        pedido: evento.pedidoId,
        referencia: evento.pedido.referencia,
        situacao: evento.situacao,
        ...(evento.motivoDoCancelamento && { motivoDoCancelamento: evento.motivoDoCancelamento }),
        ...(evento.coletaPrevistaEm && { coletaPrevistaEm: evento.coletaPrevistaEm.toISOString() }),
        em: evento.em.toISOString(),
      }),
    )
    const timestamp = String(Math.floor(assinadoEm.getTime() / 1000))
    const status = await this.postar(corpo, timestamp)
    const entregue = status !== null && status >= 200 && status < 300
    // Depois do reenvio, a escala recomeça: contam só as tentativas desde ele (SPEC-024 CA-22)
    const feitas = evento.tentativas.filter((tentativa) => !desde || tentativa.em >= desde).length
    const proxima = INTERVALOS_EM_MINUTOS[feitas] ?? INTERVALO_FINAL_EM_MINUTOS

    await this.prisma.$transaction([
      this.prisma.tentativaDoWebhook.create({
        data: { eventoId: evento.id, numero, em: agora, status },
      }),
      this.prisma.eventoDoWebhook.update({
        where: { id: evento.id },
        data: entregue
          ? { envio: 'entregue', proximaEm: null }
          : { proximaEm: new Date(agora.getTime() + proxima * MINUTO) },
      }),
    ])
    const acao = entregue ? 'webhook.enviado' : 'webhook.falhou'
    this.logger.info({ acao, ...dados, tentativa: numero, status }, acao)
  }

  // O status da resposta, ou null sem conexão ou sem resposta em 10 segundos
  private async postar(corpo: string, timestamp: string): Promise<number | null> {
    try {
      const resposta = await fetch(this.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [CABECALHO_DO_TIMESTAMP]: timestamp,
          [CABECALHO_DA_ASSINATURA]: assinar(this.segredo, timestamp, corpo),
          // Sem requisição de origem: a rodada é o começo do rastro (ADR-014)
          [HEADER_DO_TRACE_ID]: randomBytes(16).toString('hex'),
        },
        body: corpo,
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      })
      return resposta.status
    } catch {
      return null
    }
  }
}
