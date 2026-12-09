import { Injectable } from '@nestjs/common'
import type { VeiculoDaEntrega } from '@elos/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Configuracao, Tarifa } from '../../generated/prisma/client.js'

@Injectable()
export class ConfiguracaoService {
  constructor(private readonly prisma: PrismaService) {}

  ler(): Promise<Configuracao> {
    return this.prisma.configuracao.findUniqueOrThrow({ where: { id: 1 } })
  }

  tarifaDe(veiculo: VeiculoDaEntrega): Promise<Tarifa> {
    return this.prisma.tarifa.findUniqueOrThrow({ where: { veiculo } })
  }
}
