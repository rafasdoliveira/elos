import { Controller, Get } from '@nestjs/common'
import type { RespostaDaSaude } from '@elos/contratos'

import { Publica } from '../../compartilhado/sessao/decoradores.js'
import { SaudeService } from './saude.service.js'

// Pública: o healthcheck e o deploy consultam sem sessão
@Controller('saude')
@Publica()
export class SaudeController {
  constructor(private readonly saude: SaudeService) {}

  @Get()
  verificar(): Promise<RespostaDaSaude> {
    return this.saude.verificar()
  }
}
