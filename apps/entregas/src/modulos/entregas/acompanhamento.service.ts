import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Interval } from '@nestjs/schedule'
import type { EventoDaEntrega } from '@elos/contratos'

import type { Entrega } from '../../generated/prisma/client.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { Simulador } from './simulador.js'

// Com os webhooks do simulador, a consulta é só a rede de segurança (SPEC-023, CA-14)
export const INTERVALO_MS = 5 * 60 * 1000
export const FINAIS = ['entregue', 'sem-entregador', 'cancelado']

// A entrega que ainda pode mudar para uma situação de "em": fora do fim e com a situação gravada
// mais antiga. Na condição do update, o PostgreSQL a confere de novo depois de esperar a trava da
// linha, e dois avisos ao mesmo tempo não se desfazem
export function maisAntigaQue(referencia: string, em: Date) {
  return { referencia, situacao: { notIn: FINAIS }, situacaoEm: { lt: em } }
}
// Sem webhook há mais que isso, o pedido é consultado no simulador
const SEM_EVENTO_HA_MS = 5 * 60 * 1000
const TEMPO_LIMITE_MS = 10_000

// A situação chega pelo webhook do simulador (SPEC-023); a rodada consulta só o pedido sem nenhum
// evento há mais de 5 minutos, e avisa a api de cada mudança. O aviso que falhar sai de novo na
// rodada seguinte, porque a situação avisada só muda quando a api responde 2xx (SPEC-019, CA-14)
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

  async acompanhar(agora = new Date()): Promise<void> {
    // Ainda no caminho, ou já no fim sem a api saber do fim (uma situação final não muda mais)
    const entregas = await this.prisma.entrega.findMany({
      where: {
        OR: [{ situacao: { notIn: FINAIS } }, { avisada: null }, { avisada: { notIn: FINAIS } }],
      },
    })
    for (const entrega of entregas) {
      try {
        await this.atualizar(entrega, agora)
      } catch (erro) {
        this.logger.warn({ codigo: entrega.codigo, erro }, 'Entrega não acompanhada nesta rodada')
      }
    }
  }

  private async atualizar(entrega: Entrega, agora: Date): Promise<void> {
    let atual = entrega
    const ultimoSinal = entrega.ultimoEventoEm ?? entrega.criadaEm
    const semEvento = agora.getTime() - ultimoSinal.getTime() > SEM_EVENTO_HA_MS
    if (!FINAIS.includes(entrega.situacao) && semEvento) {
      const pedido = await this.simulador.consultar(entrega.codigo)
      const ultima = pedido.historico.at(-1)
      if (pedido.situacao !== entrega.situacao) {
        const em = ultima ? new Date(ultima.em) : agora
        // Um webhook pode ter gravado uma situação mais nova durante a consulta: a condição no
        // banco não deixa a resposta atrasada desfazê-la (SPEC-023, CA-11)
        await this.prisma.entrega.updateMany({
          where: maisAntigaQue(entrega.referencia, em),
          data: {
            situacao: pedido.situacao,
            situacaoEm: em,
            coletaPrevistaEm: pedido.coletaPrevistaEm ? new Date(pedido.coletaPrevistaEm) : null,
          },
        })
        atual = await this.prisma.entrega.findUniqueOrThrow({
          where: { referencia: entrega.referencia },
        })
      }
    }
    await this.avisarSePreciso(atual)
  }

  // A api fica sabendo da situação atual, se ainda não sabe; o webhook também usa (SPEC-023)
  async avisarSePreciso(atual: Entrega): Promise<void> {
    if (atual.avisada === atual.situacao) return
    await this.avisar({
      referencia: atual.referencia,
      codigo: atual.codigo,
      situacao: atual.situacao as EventoDaEntrega['situacao'],
      ...(atual.coletaPrevistaEm && { coletaPrevistaEm: atual.coletaPrevistaEm.toISOString() }),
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
