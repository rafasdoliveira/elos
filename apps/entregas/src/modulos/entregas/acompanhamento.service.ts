import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Interval } from '@nestjs/schedule'
import type { EventoDaEntrega } from '@elos/contratos'

import type { Entrega } from '../../generated/prisma/client.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { Simulador } from './simulador.js'

export const INTERVALO_MS = 15_000
const FINAIS = ['entregue', 'sem-entregador', 'cancelado']
const TEMPO_LIMITE_MS = 10_000

// Até o simulador ter webhooks (ADR-022), o serviço consulta os pedidos que ainda não chegaram ao
// fim e avisa a api de cada mudança. O aviso que falhar sai de novo na rodada seguinte, porque a
// situação avisada só muda quando a api responde 2xx (SPEC-019, CA-14)
@Injectable()
export class AcompanhamentoService {
  private readonly logger = new Logger(AcompanhamentoService.name)
  private rodando = false
  private readonly urlDaApi: string
  private readonly token: string

  constructor(
    private readonly prisma: PrismaService,
    private readonly simulador: Simulador,
    config: ConfigService,
  ) {
    this.urlDaApi = config.getOrThrow<string>('API_URL')
    this.token = config.getOrThrow<string>('ENTREGAS_TOKEN')
  }

  @Interval(INTERVALO_MS)
  async rodada(): Promise<void> {
    // Uma rodada lenta não pode encavalar com a próxima
    if (this.rodando) return
    this.rodando = true
    try {
      await this.acompanhar()
    } finally {
      this.rodando = false
    }
  }

  async acompanhar(): Promise<void> {
    // Ainda no caminho, ou já no fim sem a api saber do fim (uma situação final não muda mais)
    const entregas = await this.prisma.entrega.findMany({
      where: {
        OR: [{ situacao: { notIn: FINAIS } }, { avisada: null }, { avisada: { notIn: FINAIS } }],
      },
    })
    for (const entrega of entregas) {
      try {
        await this.atualizar(entrega)
      } catch (erro) {
        this.logger.warn({ codigo: entrega.codigo, erro }, 'Entrega não acompanhada nesta rodada')
      }
    }
  }

  private async atualizar(entrega: Entrega): Promise<void> {
    let atual = entrega
    if (!FINAIS.includes(entrega.situacao)) {
      const pedido = await this.simulador.consultar(entrega.codigo)
      const ultima = pedido.historico.at(-1)
      if (pedido.situacao !== entrega.situacao) {
        atual = await this.prisma.entrega.update({
          where: { referencia: entrega.referencia },
          data: {
            situacao: pedido.situacao,
            situacaoEm: ultima ? new Date(ultima.em) : new Date(),
          },
        })
      }
    }
    if (atual.avisada === atual.situacao) return
    await this.avisar({
      referencia: atual.referencia,
      codigo: atual.codigo,
      situacao: atual.situacao as EventoDaEntrega['situacao'],
      em: atual.situacaoEm.toISOString(),
    })
    await this.prisma.entrega.update({
      where: { referencia: atual.referencia },
      data: { avisada: atual.situacao },
    })
  }

  private async avisar(evento: EventoDaEntrega): Promise<void> {
    const resposta = await fetch(new URL('/interno/entregas/eventos', this.urlDaApi), {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(evento),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    })
    if (!resposta.ok) throw new Error(`A api respondeu ${resposta.status} ao aviso`)
    this.logger.log(
      { acao: 'entrega.avisada', codigo: evento.codigo, situacao: evento.situacao },
      'Api avisada da entrega',
    )
  }
}
