import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { TentativasDeEntregaService } from './tentativas-de-entrega.service.js'

// A cada minuto: o novo pedido depois do cancelamento sai em até um minuto (SPEC-025)
@Injectable()
export class RodadaDaEntrega {
  private executando = false

  constructor(private readonly tentativas: TentativasDeEntregaService) {}

  @Interval(60 * 1000)
  async rodar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte
    if (this.executando) return
    this.executando = true
    try {
      await this.tentativas.rodada(new Date())
    } finally {
      this.executando = false
    }
  }
}
