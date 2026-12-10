import { Module } from '@nestjs/common'

import { EntregasModule } from '../../compartilhado/entregas/entregas.module.js'
import { PontuacaoModule } from '../pontuacao/pontuacao.module.js'

import { AvisosAoDoadorService } from './avisos-ao-doador.service.js'
import { AvisosDaEntregaService } from './avisos-da-entrega.service.js'
import { ConexoesService } from './conexoes.service.js'
import { DevolucaoService } from './devolucao.service.js'
import { EsperaDaEntregaService } from './espera-da-entrega.service.js'
import { EventosDaEntregaController } from './eventos-da-entrega.controller.js'
import { PropostasController } from './propostas.controller.js'
import { PropostasService } from './propostas.service.js'
import { RodadaDaConexao } from './rodada-da-conexao.js'
import { RodadaDaEntrega } from './rodada-da-entrega.js'
import { TentativasDeEntregaService } from './tentativas-de-entrega.service.js'

@Module({
  imports: [EntregasModule, PontuacaoModule],
  controllers: [PropostasController, EventosDaEntregaController],
  providers: [
    ConexoesService,
    PropostasService,
    RodadaDaConexao,
    TentativasDeEntregaService,
    EsperaDaEntregaService,
    DevolucaoService,
    AvisosDaEntregaService,
    AvisosAoDoadorService,
    RodadaDaEntrega,
  ],
})
export class ConexoesModule {}
