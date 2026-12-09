import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { ConexoesService } from './conexoes.service.js'

// A rodada da conexão a cada minuto (SPEC-010; a ordem está no ConexoesService.rodada). O prazo mais
// curto é de 2 horas, então um minuto de atraso não pesa
@Injectable()
export class RodadaDaConexao {
  private executando = false

  constructor(private readonly conexoes: ConexoesService) {}

  @Interval(60 * 1000)
  async rodar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte
    if (this.executando) return
    this.executando = true
    try {
      await this.conexoes.rodada(new Date())
    } finally {
      this.executando = false
    }
  }
}
