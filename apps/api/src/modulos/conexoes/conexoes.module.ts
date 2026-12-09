import { Module } from '@nestjs/common'

import { EntregasModule } from '../../compartilhado/entregas/entregas.module.js'
import { PontuacaoModule } from '../pontuacao/pontuacao.module.js'

import { ConexoesService } from './conexoes.service.js'
import { EventosDaEntregaController } from './eventos-da-entrega.controller.js'
import { PropostasController } from './propostas.controller.js'
import { PropostasService } from './propostas.service.js'
import { RodadaDaConexao } from './rodada-da-conexao.js'

@Module({
  imports: [EntregasModule, PontuacaoModule],
  controllers: [PropostasController, EventosDaEntregaController],
  providers: [ConexoesService, PropostasService, RodadaDaConexao],
})
export class ConexoesModule {}
