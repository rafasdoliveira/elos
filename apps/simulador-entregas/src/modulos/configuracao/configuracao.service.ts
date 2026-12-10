import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type {
  ConfiguracaoDaSimulacao,
  RespostaDaConfiguracao,
  VeiculoDaEntrega,
} from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { urlDoWebhook } from '../../compartilhado/url-do-webhook.js'
import type { Configuracao, Tarifa } from '../../generated/prisma/client.js'

@Injectable()
export class ConfiguracaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConfiguracaoService.name)
  }

  ler(): Promise<Configuracao> {
    return this.prisma.configuracao.findUniqueOrThrow({ where: { id: 1 } })
  }

  tarifaDe(veiculo: VeiculoDaEntrega): Promise<Tarifa> {
    return this.prisma.tarifa.findUniqueOrThrow({ where: { veiculo } })
  }

  async paraOPainel(): Promise<RespostaDaConfiguracao> {
    const [{ id: _id, ...valores }, { veiculo: _moto, ...moto }, { veiculo: _carro, ...carro }] =
      await Promise.all([this.ler(), this.tarifaDe('moto'), this.tarifaDe('carro')])
    return { ...valores, tarifas: { moto, carro }, urlDoWebhook: urlDoWebhook(this.config).href }
  }

  // Vale na hora: as cotações e as rodadas leem o banco a cada vez (SPEC-027)
  async trocar({ tarifas, ...valores }: ConfiguracaoDaSimulacao): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.configuracao.update({ where: { id: 1 }, data: valores }),
      this.prisma.tarifa.update({ where: { veiculo: 'moto' }, data: tarifas.moto }),
      this.prisma.tarifa.update({ where: { veiculo: 'carro' }, data: tarifas.carro }),
    ])
    // Sem os valores (CA-8)
    this.logger.info({ acao: 'operador.configurou' }, 'operador.configurou')
  }
}
