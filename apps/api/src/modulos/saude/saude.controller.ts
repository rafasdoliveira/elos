import { Controller, Get } from '@nestjs/common'
import type { RespostaDaSaude } from '@prato-cheio/contratos'

import { SaudeService } from './saude.service.js'

@Controller('saude')
export class SaudeController {
  constructor(private readonly saude: SaudeService) {}

  @Get()
  verificar(): Promise<RespostaDaSaude> {
    return this.saude.verificar()
  }
}
