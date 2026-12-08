import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'
import type { RespostaDaSaude } from '@elos/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

@Injectable()
export class SaudeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    // PinoLogger direto, como no DoadoresService: não depende da ordem de carga dos módulos
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SaudeService.name)
  }

  async verificar(): Promise<RespostaDaSaude> {
    // A imagem recebe a VERSAO no build; fora dela (pnpm dev, testes) não há tag para mostrar
    const versao = this.config.get<string>('VERSAO') || 'desenvolvimento'
    try {
      await this.prisma.$queryRaw`SELECT 1`
      return { situacao: 'ok', banco: 'ok', versao }
    } catch (erro) {
      // O motivo vai só para o log, que o alerta "Banco indisponível" do Grafana procura (#19); a
      // resposta não o leva, porque a rota é pública (AGENTS.md, "Dados sensíveis")
      this.logger.warn({ evento: 'saude.banco-indisponivel', erro }, 'saude.banco-indisponivel')
      return { situacao: 'ok', banco: 'indisponivel', versao }
    }
  }
}
