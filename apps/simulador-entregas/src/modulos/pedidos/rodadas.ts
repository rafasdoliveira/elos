import { Injectable } from '@nestjs/common'
import { Cron, Interval } from '@nestjs/schedule'

import { AvancoService } from './avanco.service.js'
import { LimpezaService } from './limpeza.service.js'

@Injectable()
export class Rodadas {
  private avancando = false

  constructor(
    private readonly avanco: AvancoService,
    private readonly limpeza: LimpezaService,
  ) {}

  @Interval(15 * 1000)
  async avancar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte: sortearia a mesma falha duas vezes
    if (this.avancando) return
    this.avancando = true
    try {
      await this.avanco.rodada(new Date())
    } finally {
      this.avancando = false
    }
  }

  @Cron('0 3 * * *', { timeZone: 'America/Fortaleza' })
  async limpar(): Promise<void> {
    await this.limpeza.limpar(new Date())
  }
}
