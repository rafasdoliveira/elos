import { Injectable, Logger } from '@nestjs/common'
import type {
  CotacaoDaEntrega,
  PedidoDaEntrega,
  RespostaDaCotacaoDaEntrega,
  RespostaDaEntrega,
  SituacaoDaEntrega,
} from '@elos/contratos'

import type { Entrega } from '../../generated/prisma/client.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { Simulador } from './simulador.js'

export function paraResposta(entrega: Entrega): RespostaDaEntrega {
  return {
    referencia: entrega.referencia,
    codigo: entrega.codigo,
    veiculo: entrega.veiculo as RespostaDaEntrega['veiculo'],
    valorEmCentavos: entrega.valorEmCentavos,
    situacao: entrega.situacao as SituacaoDaEntrega,
  }
}

@Injectable()
export class EntregasService {
  private readonly logger = new Logger(EntregasService.name)
  constructor(
    private readonly prisma: PrismaService,
    private readonly simulador: Simulador,
  ) {}

  cotar(corpo: CotacaoDaEntrega): Promise<RespostaDaCotacaoDaEntrega> {
    return this.simulador.cotar(corpo as Parameters<Simulador['cotar']>[0])
  }

  // A referência é o id da proposta: pedir de novo devolve a entrega que já existe, sem outro
  // pedido no provedor (ADR-018, chave de idempotência)
  async pedir(corpo: PedidoDaEntrega): Promise<RespostaDaEntrega> {
    const existente = await this.prisma.entrega.findUnique({
      where: { referencia: corpo.referencia },
    })
    if (existente) return paraResposta(existente)
    const pedido = await this.simulador.pedir(corpo as Parameters<Simulador['pedir']>[0])
    const ultima = pedido.historico.at(-1)
    const entrega = await this.prisma.entrega.create({
      data: {
        referencia: corpo.referencia,
        codigo: pedido.id,
        veiculo: pedido.veiculo,
        valorEmCentavos: pedido.valorEmCentavos,
        situacao: pedido.situacao,
        situacaoEm: ultima ? new Date(ultima.em) : new Date(),
      },
    })
    this.logger.log({ acao: 'entrega.pedida', codigo: entrega.codigo }, 'Entrega pedida')
    return paraResposta(entrega)
  }
}
