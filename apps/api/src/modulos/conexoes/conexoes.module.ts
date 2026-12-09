import { Module } from '@nestjs/common'

import { ConexoesService } from './conexoes.service.js'
import { RodadaDaConexao } from './rodada-da-conexao.js'

@Module({
  providers: [ConexoesService, RodadaDaConexao],
})
export class ConexoesModule {}
