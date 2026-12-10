import { Module } from '@nestjs/common'

import { AcompanhamentoService } from './acompanhamento.service.js'
import { EntregasController } from './entregas.controller.js'
import { EntregasService } from './entregas.service.js'
import { EventosService } from './eventos.service.js'
import { ProvedorController } from './provedor.controller.js'
import { Simulador } from './simulador.js'

@Module({
  controllers: [EntregasController, ProvedorController],
  providers: [EntregasService, AcompanhamentoService, EventosService, Simulador],
})
export class EntregasModule {}
