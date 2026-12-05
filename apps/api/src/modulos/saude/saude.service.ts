import { Injectable } from '@nestjs/common'
import type { RespostaDaSaude } from '@prato-cheio/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

@Injectable()
export class SaudeService {
  constructor(private readonly prisma: PrismaService) {}

  async verificar(): Promise<RespostaDaSaude> {
    try {
      await this.prisma.$queryRaw`SELECT 1`
      return { situacao: 'ok', banco: 'ok' }
    } catch {
      // O motivo da falha não vai na resposta: a rota é pública (AGENTS.md, "Dados sensíveis")
      return { situacao: 'ok', banco: 'indisponivel' }
    }
  }
}
