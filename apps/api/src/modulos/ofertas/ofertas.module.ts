import { Module } from '@nestjs/common'

import { OfertasVencidas } from './ofertas-vencidas.js'
import { OfertasController } from './ofertas.controller.js'
import { OfertasService } from './ofertas.service.js'

@Module({
  controllers: [OfertasController],
  providers: [OfertasService, OfertasVencidas],
})
export class OfertasModule {}
