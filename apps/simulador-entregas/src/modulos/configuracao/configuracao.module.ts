import { Module } from '@nestjs/common'

import { ConfiguracaoService } from './configuracao.service.js'

@Module({
  providers: [ConfiguracaoService],
  exports: [ConfiguracaoService],
})
export class ConfiguracaoModule {}
