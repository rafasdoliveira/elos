import { Injectable } from '@nestjs/common'
import { Interval } from '@nestjs/schedule'

import { WebhooksService } from './webhooks.service.js'

@Injectable()
export class RodadaDosWebhooks {
  private enviando = false

  constructor(private readonly webhooks: WebhooksService) {}

  // A cada 5 segundos: o aviso sai logo depois da mudança, sem segurar a gravação dela
  @Interval(5 * 1000)
  async enviar(): Promise<void> {
    // Uma rodada lenta não pode sobrepor a seguinte: mandaria o mesmo evento duas vezes
    if (this.enviando) return
    this.enviando = true
    try {
      await this.webhooks.rodada(new Date())
    } finally {
      this.enviando = false
    }
  }
}
