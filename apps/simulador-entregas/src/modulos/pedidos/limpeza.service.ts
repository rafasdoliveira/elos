import { Injectable } from '@nestjs/common'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

const GUARDA_EM_MS = 30 * 24 * 60 * 60 * 1000

// Endereços e contatos saem 30 dias depois do fim do pedido (ADR-022)
@Injectable()
export class LimpezaService {
  constructor(private readonly prisma: PrismaService) {}

  async limpar(agora: Date): Promise<void> {
    const vencido = { finalizadoEm: { lt: new Date(agora.getTime() - GUARDA_EM_MS) } }
    await this.prisma.$transaction([
      this.prisma.pedido.updateMany({
        where: vencido,
        data: {
          enderecoDeColeta: null,
          contatoDeColeta: null,
          enderecoDeEntrega: null,
          contatoDeEntrega: null,
        },
      }),
      // O CEP faz parte do endereço; a cotação dividida com um pedido recente espera por ele
      this.prisma.cotacao.updateMany({
        where: { pedidos: { some: {}, every: vencido } },
        data: { cepDeColeta: null, cepDeEntrega: null },
      }),
    ])
  }
}
