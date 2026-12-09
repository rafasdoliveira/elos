import { Module } from '@nestjs/common'

import { PontuacaoModule } from '../pontuacao/pontuacao.module.js'

import { ConexoesService } from './conexoes.service.js'
import { PropostasController } from './propostas.controller.js'
import { PropostasService } from './propostas.service.js'
import { RodadaDaConexao } from './rodada-da-conexao.js'

@Module({
  imports: [PontuacaoModule],
  controllers: [PropostasController],
  providers: [ConexoesService, PropostasService, RodadaDaConexao],
})
export class ConexoesModule {}
