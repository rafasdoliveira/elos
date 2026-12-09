import { Module } from '@nestjs/common'

import { ConsultasPendentesDasInstituicoes } from './consultas-pendentes.js'
import { InstituicoesController } from './instituicoes.controller.js'
import { InstituicoesService } from './instituicoes.service.js'

@Module({
  controllers: [InstituicoesController],
  providers: [InstituicoesService, ConsultasPendentesDasInstituicoes],
})
export class InstituicoesModule {}
