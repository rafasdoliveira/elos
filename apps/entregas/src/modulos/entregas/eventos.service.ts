import { createHmac, timingSafeEqual } from 'node:crypto'

import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  JANELA_DO_EVENTO_EM_SEGUNDOS,
  MENSAGEM_DE_ASSINATURA_INVALIDA,
  MENSAGEM_DE_EVENTO_FORA_DO_PRAZO,
  MENSAGEM_DE_EVENTO_INVALIDO,
  MENSAGEM_DO_SEGREDO_DO_WEBHOOK,
  PREFIXO_DA_ASSINATURA,
  TAMANHO_MINIMO_DO_SEGREDO_DO_WEBHOOK,
  eventoDoPedidoDeEntrega,
  type EventoDoPedidoDeEntrega,
} from '@elos/contratos'

import { ErroDaApi } from '../../compartilhado/erros/erro-da-api.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { Prisma, type Entrega } from '../../generated/prisma/client.js'
import { AcompanhamentoService, maisAntigaQue } from './acompanhamento.service.js'

export interface Cabecalhos {
  assinatura: string | undefined
  timestamp: string | undefined
}

type Recusa = 'assinatura' | 'prazo' | 'corpo'

function lerCorpo(corpo: Buffer): EventoDoPedidoDeEntrega | null {
  try {
    const lido = eventoDoPedidoDeEntrega.safeParse(JSON.parse(corpo.toString('utf8')))
    return lido.success ? lido.data : null
  } catch {
    return null
  }
}

// Recebe os webhooks do simulador (SPEC-023, ADR-022): confere a assinatura e o prazo, ignora o
// evento repetido ou atrasado, grava a situação e avisa a api como a rodada faz (SPEC-019)
@Injectable()
export class EventosService {
  private readonly logger = new Logger(EventosService.name)
  private readonly segredo: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly acompanhamento: AcompanhamentoService,
    config: ConfigService,
  ) {
    const segredo = config.get<string>('SIMULADOR_SEGREDO_DO_WEBHOOK') ?? ''
    if (segredo.length < TAMANHO_MINIMO_DO_SEGREDO_DO_WEBHOOK) {
      throw new Error(MENSAGEM_DO_SEGREDO_DO_WEBHOOK)
    }
    this.segredo = segredo
  }

  async receber(corpo: Buffer, cabecalhos: Cabecalhos, agora = new Date()): Promise<void> {
    if (!this.assinaturaConfere(corpo, cabecalhos)) {
      this.recusar('assinatura', HttpStatus.UNAUTHORIZED, MENSAGEM_DE_ASSINATURA_INVALIDA)
    }
    const segundos = Number(cabecalhos.timestamp)
    const foraDoPrazo = Math.abs(agora.getTime() / 1000 - segundos) > JANELA_DO_EVENTO_EM_SEGUNDOS
    if (!Number.isFinite(segundos) || foraDoPrazo) {
      this.recusar('prazo', HttpStatus.UNAUTHORIZED, MENSAGEM_DE_EVENTO_FORA_DO_PRAZO)
    }
    const evento = lerCorpo(corpo)
    if (!evento) this.recusar('corpo', HttpStatus.BAD_REQUEST, MENSAGEM_DE_EVENTO_INVALIDO)

    const mudada = await this.aplicar(evento, agora)
    if (!mudada) return
    try {
      await this.acompanhamento.avisarSePreciso(mudada)
    } catch (erro) {
      // O evento já está gravado: a rodada avisa a api depois (SPEC-019, CA-14)
      this.logger.warn({ codigo: mudada.codigo, erro }, 'Api não avisada do evento')
    }
  }

  // Devolve a entrega mudada, ou null quando o evento não muda nada
  private async aplicar(evento: EventoDoPedidoDeEntrega, agora: Date): Promise<Entrega | null> {
    const dados = { pedido: evento.pedido, situacao: evento.situacao }
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.eventoRecebido.create({ data: { id: evento.id } })
        const em = new Date(evento.em)
        // Um evento atrasado não desfaz o que já se sabe: o coletado não volta depois do entregue.
        // Só o evento que muda adia a consulta da rodada: o atrasado não diz a situação de agora
        const { count } = await tx.entrega.updateMany({
          where: maisAntigaQue(evento.referencia, em),
          data: {
            situacao: evento.situacao,
            situacaoEm: em,
            ultimoEventoEm: agora,
            coletaPrevistaEm: evento.coletaPrevistaEm ? new Date(evento.coletaPrevistaEm) : null,
          },
        })
        const entrega = await tx.entrega.findUnique({ where: { referencia: evento.referencia } })
        if (!entrega) {
          this.logger.log({ acao: 'evento.ignorado', ...dados }, 'evento.ignorado')
          return null
        }
        this.logger.log({ acao: 'evento.recebido', ...dados }, 'evento.recebido')
        return count > 0 ? entrega : null
      })
    } catch (erro) {
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        this.logger.log({ acao: 'evento.repetido', ...dados }, 'evento.repetido')
        return null
      }
      throw erro
    }
  }

  private assinaturaConfere(corpo: Buffer, { assinatura, timestamp }: Cabecalhos): boolean {
    if (!assinatura || !timestamp) return false
    const esperada = Buffer.from(
      `${PREFIXO_DA_ASSINATURA}${createHmac('sha256', this.segredo).update(`${timestamp}.`).update(corpo).digest('hex')}`,
    )
    const recebida = Buffer.from(assinatura)
    // Mesmo tamanho antes do timingSafeEqual, que recusa tamanhos diferentes
    return recebida.length === esperada.length && timingSafeEqual(recebida, esperada)
  }

  // Sem o corpo, a assinatura ou o segredo no log (ADR-014)
  private recusar(motivo: Recusa, status: HttpStatus, mensagem: string): never {
    this.logger.warn({ acao: 'evento.recusado', motivo }, 'evento.recusado')
    throw new ErroDaApi(status, mensagem)
  }
}
