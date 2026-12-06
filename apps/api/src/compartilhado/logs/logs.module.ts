import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_FILTER } from '@nestjs/core'
import { LoggerModule } from 'nestjs-pino'

import { FiltroDeExcecoes } from './filtro-de-excecoes.js'
import { opcoesDoLogger } from './opcoes-do-logger.js'
import { RegistroDeAcoes } from './registro-de-acoes.js'

@Global()
@Module({
  imports: [LoggerModule.forRootAsync({ inject: [ConfigService], useFactory: opcoesDoLogger })],
  providers: [RegistroDeAcoes, { provide: APP_FILTER, useClass: FiltroDeExcecoes }],
  exports: [RegistroDeAcoes],
})
export class LogsModule {}
