import { Module } from '@nestjs/common'

import { AcompanhamentoService } from './acompanhamento.service.js'
import { EntregasController } from './entregas.controller.js'
import { EntregasService } from './entregas.service.js'
import { Simulador } from './simulador.js'

@Module({
  controllers: [EntregasController],
  providers: [EntregasService, AcompanhamentoService, Simulador],
})
export class EntregasModule {}
