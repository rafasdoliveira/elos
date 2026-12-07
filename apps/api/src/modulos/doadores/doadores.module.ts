import { Module } from '@nestjs/common'

import { ConsultasPendentes } from './consultas-pendentes.js'
import { DoadoresController } from './doadores.controller.js'
import { DoadoresService } from './doadores.service.js'

@Module({
  controllers: [DoadoresController],
  providers: [DoadoresService, ConsultasPendentes],
})
export class DoadoresModule {}
