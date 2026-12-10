import { Controller, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common'
import { CABECALHO_DA_ASSINATURA, CABECALHO_DO_TIMESTAMP } from '@elos/contratos'
import type { Request } from 'express'

import { EventosService } from './eventos.service.js'

function cabecalho(requisicao: Request, nome: string): string | undefined {
  const valor = requisicao.headers[nome]
  return Array.isArray(valor) ? valor[0] : valor
}

// O simulador chama pela rede interna, com o webhook assinado no lugar do token (SPEC-023, CA-13).
// A assinatura vale para o corpo como chegou: por isso o corpo cru, e não o JSON já lido
@Controller('provedor')
export class ProvedorController {
  constructor(private readonly eventos: EventosService) {}

  @Post('eventos')
  @HttpCode(200)
  async receber(@Req() requisicao: RawBodyRequest<Request>): Promise<void> {
    await this.eventos.receber(requisicao.rawBody ?? Buffer.alloc(0), {
      assinatura: cabecalho(requisicao, CABECALHO_DA_ASSINATURA),
      timestamp: cabecalho(requisicao, CABECALHO_DO_TIMESTAMP),
    })
  }
}
