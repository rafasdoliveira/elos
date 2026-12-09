import { Injectable } from '@nestjs/common'
import type { PedidoDeCotacao, RespostaDaCotacao } from '@elos/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { ConfiguracaoService } from '../configuracao/configuracao.service.js'
import { distanciaEmDecimos, valorEmCentavos } from './calculo.js'

const VALIDADE_EM_MS = 15 * 60 * 1000

@Injectable()
export class CotacoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuracao: ConfiguracaoService,
  ) {}

  async cotar(corpo: PedidoDeCotacao, agora: Date): Promise<RespostaDaCotacao> {
    const { veiculo, coleta, entrega } = corpo
    const tarifa = await this.configuracao.tarifaDe(veiculo)
    const decimos = distanciaEmDecimos(coleta.cep, entrega.cep)
    const cotacao = await this.prisma.cotacao.create({
      data: {
        veiculo,
        cepDeColeta: coleta.cep,
        cepDeEntrega: entrega.cep,
        distanciaEmDecimos: decimos,
        valorEmCentavos: valorEmCentavos(tarifa, decimos),
        prazoEmMinutos: tarifa.prazoEmMinutos,
        validaAte: new Date(agora.getTime() + VALIDADE_EM_MS),
      },
    })
    return {
      id: cotacao.id,
      veiculo,
      distanciaEmKm: decimos / 10,
      valorEmCentavos: cotacao.valorEmCentavos,
      prazoEmMinutos: cotacao.prazoEmMinutos,
      validaAte: cotacao.validaAte.toISOString(),
    }
  }
}
