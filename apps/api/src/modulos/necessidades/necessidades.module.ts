import { Module } from '@nestjs/common'

import { NecessidadesVencidas } from './necessidades-vencidas.js'
import { NecessidadesController } from './necessidades.controller.js'
import { NecessidadesService } from './necessidades.service.js'

@Module({
  controllers: [NecessidadesController],
  providers: [NecessidadesService, NecessidadesVencidas],
})
export class NecessidadesModule {}
