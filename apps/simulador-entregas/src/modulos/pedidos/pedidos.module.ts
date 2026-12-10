import { Module } from '@nestjs/common'

import { ConfiguracaoModule } from '../configuracao/configuracao.module.js'
import { AvancoService } from './avanco.service.js'
import { LimpezaService } from './limpeza.service.js'
import { PedidosController } from './pedidos.controller.js'
import { PedidosService } from './pedidos.service.js'
import { Rodadas } from './rodadas.js'
import { Sorteio } from './sorteio.js'

@Module({
  imports: [ConfiguracaoModule],
  controllers: [PedidosController],
  providers: [PedidosService, AvancoService, LimpezaService, Sorteio, Rodadas],
  exports: [PedidosService],
})
export class PedidosModule {}
