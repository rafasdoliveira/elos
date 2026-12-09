import { Injectable } from '@nestjs/common'
import { PinoLogger } from 'nestjs-pino'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Configuracao, Pedido } from '../../generated/prisma/client.js'
import { ConfiguracaoService } from '../configuracao/configuracao.service.js'
import { type Mudanca, PedidosService } from './pedidos.service.js'
import { Sorteio } from './sorteio.js'

const MINUTO = 60 * 1000
// Fixo: a tela 6.4 não tem um tempo para a saída do ponto de coleta (SPEC-017)
const MINUTOS_ATE_SAIR_DA_COLETA = 1

function passaram(minutos: number, desde: Date, agora: Date): boolean {
  return agora.getTime() - desde.getTime() >= minutos * MINUTO
}

@Injectable()
export class AvancoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuracao: ConfiguracaoService,
    private readonly pedidos: PedidosService,
    private readonly sorteio: Sorteio,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AvancoService.name)
  }

  async rodada(agora: Date): Promise<void> {
    const configuracao = await this.configuracao.ler()
    if (configuracao.modoManual) return
    const emAndamento = await this.prisma.pedido.findMany({ where: { finalizadoEm: null } })
    for (const pedido of emAndamento) {
      try {
        const mudanca = this.proxima(pedido, configuracao, agora)
        if (mudanca) await this.pedidos.mudar(pedido.id, [pedido.situacao], mudanca, agora)
      } catch (erro) {
        // Um pedido com erro não segura os outros; a próxima rodada tenta de novo
        this.logger.error({ erro, pedidoId: pedido.id }, 'Falha ao avançar o pedido')
      }
    }
  }

  private proxima(pedido: Pedido, config: Configuracao, agora: Date): Mudanca | null {
    const { situacao, situacaoDesde, coletadoEm } = pedido
    if (situacao === 'recebido' && passaram(config.minutosAteDesignar, situacaoDesde, agora)) {
      return this.sorteio.acontece(config.falhaSemEntregador)
        ? { situacao: 'sem-entregador' }
        : { situacao: 'entregador-designado' }
    }
    if (
      situacao === 'entregador-designado' &&
      passaram(config.minutosAteColeta, situacaoDesde, agora)
    ) {
      return this.sorteio.acontece(config.falhaCancelamento)
        ? { situacao: 'cancelado', motivo: 'entregador' }
        : { situacao: 'coletado' }
    }
    if (situacao === 'coletado' && passaram(MINUTOS_ATE_SAIR_DA_COLETA, situacaoDesde, agora)) {
      return { situacao: 'a-caminho-da-entrega' }
    }
    if (
      situacao === 'a-caminho-da-entrega' &&
      passaram(config.minutosAteEntrega, coletadoEm ?? situacaoDesde, agora)
    ) {
      return { situacao: 'entregue' }
    }
    return null
  }
}
