import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { DoadoresService } from './doadores.service.js'

// Confere a cada minuto se há consulta de CNPJ com a nova tentativa vencida (SPEC-001, CA-14).
// Cada cadastro pendente só é consultado de novo 30 minutos depois da tentativa anterior
@Injectable()
export class ConsultasPendentes {
  private executando = false

  constructor(private readonly doadores: DoadoresService) {}

  @Interval(60 * 1000)
  async verificar(): Promise<void> {
    // Uma consulta lenta não pode sobrepor a rodada seguinte
    if (this.executando) return
    this.executando = true
    try {
      await this.doadores.tentarConsultasPendentes()
    } finally {
      this.executando = false
    }
  }
}
