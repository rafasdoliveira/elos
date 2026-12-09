import { Module } from '@nestjs/common'

import {
  MensagensDaOfertaController,
  MensagensDaPropostaController,
} from './mensagens.controller.js'
import { MensagensService } from './mensagens.service.js'

@Module({
  controllers: [MensagensDaPropostaController, MensagensDaOfertaController],
  providers: [MensagensService],
})
export class MensagensModule {}
