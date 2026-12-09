import { Module } from '@nestjs/common'

import { ConfiguracaoModule } from '../configuracao/configuracao.module.js'
import { CotacoesController } from './cotacoes.controller.js'
import { CotacoesService } from './cotacoes.service.js'

@Module({
  imports: [ConfiguracaoModule],
  controllers: [CotacoesController],
  providers: [CotacoesService],
})
export class CotacoesModule {}
