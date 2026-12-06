import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { RespostaDaSaude } from '@prato-cheio/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

@Injectable()
export class SaudeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async verificar(): Promise<RespostaDaSaude> {
    // A imagem recebe a VERSAO no build; fora dela (pnpm dev, testes) não há tag para mostrar
    const versao = this.config.get<string>('VERSAO') || 'desenvolvimento'
    try {
      await this.prisma.$queryRaw`SELECT 1`
      return { situacao: 'ok', banco: 'ok', versao }
    } catch {
      // O motivo da falha não vai na resposta: a rota é pública (AGENTS.md, "Dados sensíveis")
      return { situacao: 'ok', banco: 'indisponivel', versao }
    }
  }
}
