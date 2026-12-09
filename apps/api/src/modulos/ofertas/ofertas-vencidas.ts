import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { OfertasService } from './ofertas.service.js'

// Confere a cada minuto as ofertas vencidas: a spec pede a expiração em até 15 minutos (SPEC-008, CA-11)
@Injectable()
export class OfertasVencidas {
  private executando = false

  constructor(private readonly ofertas: OfertasService) {}

  @Interval(60 * 1000)
  async verificar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte
    if (this.executando) return
    this.executando = true
    try {
      await this.ofertas.expirarVencidas(new Date())
    } finally {
      this.executando = false
    }
  }
}
