import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_FILTER } from '@nestjs/core'
import { LoggerModule } from 'nestjs-pino'

import { FiltroDeExcecoes } from '../erros/filtro-de-excecoes.js'
import { opcoesDoLogger } from './opcoes-do-logger.js'

@Global()
@Module({
  imports: [LoggerModule.forRootAsync({ inject: [ConfigService], useFactory: opcoesDoLogger })],
  providers: [{ provide: APP_FILTER, useClass: FiltroDeExcecoes }],
})
export class LogsModule {}
