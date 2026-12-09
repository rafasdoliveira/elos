import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { InstituicoesService } from './instituicoes.service.js'

// Confere a cada minuto se há consulta de CNPJ com a nova tentativa vencida (SPEC-004, CA-22).
// Cada cadastro pendente só é consultado de novo 30 minutos depois da tentativa anterior
@Injectable()
export class ConsultasPendentesDasInstituicoes {
  private executando = false

  constructor(private readonly instituicoes: InstituicoesService) {}

  @Interval(60 * 1000)
  async verificar(): Promise<void> {
    // Uma consulta lenta não pode sobrepor a rodada seguinte
    if (this.executando) return
    this.executando = true
    try {
      await this.instituicoes.tentarConsultasPendentes()
    } finally {
      this.executando = false
    }
  }
}
