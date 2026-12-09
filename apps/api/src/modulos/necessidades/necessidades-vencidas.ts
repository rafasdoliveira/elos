import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { NecessidadesService } from './necessidades.service.js'

// Confere a cada minuto as necessidades com a data-limite vencida: a spec pede o encerramento em
// até 15 minutos (SPEC-006, CA-9)
@Injectable()
export class NecessidadesVencidas {
  private executando = false

  constructor(private readonly necessidades: NecessidadesService) {}

  @Interval(60 * 1000)
  async verificar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte
    if (this.executando) return
    this.executando = true
    try {
      await this.necessidades.encerrarVencidas(new Date())
    } finally {
      this.executando = false
    }
  }
}
