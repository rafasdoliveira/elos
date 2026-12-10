import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { EsperaDaEntregaService } from './espera-da-entrega.service.js'
import { TentativasDeEntregaService } from './tentativas-de-entrega.service.js'

// A cada minuto: o novo pedido depois do cancelamento sai em até um minuto (SPEC-025)
@Injectable()
export class RodadaDaEntrega {
  private executando = false

  constructor(
    private readonly espera: EsperaDaEntregaService,
    private readonly tentativas: TentativasDeEntregaService,
  ) {}

  @Interval(60 * 1000)
  async rodar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte
    if (this.executando) return
    this.executando = true
    try {
      const agora = new Date()
      // O prazo antes: a doação que passa adiante não é pedida de novo (SPEC-026)
      await this.espera.rodada(agora)
      await this.tentativas.rodada(agora)
    } finally {
      this.executando = false
    }
  }
}
