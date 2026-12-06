import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { LogsModule } from './compartilhado/logs/logs.module.js'
import { PrismaModule } from './compartilhado/prisma/prisma.module.js'
import { SaudeModule } from './modulos/saude/saude.module.js'

@Module({
  imports: [
    // O .env fica na raiz do monorepo; no CI e em produção as variáveis vêm do ambiente
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env'] }),
    LogsModule,
    PrismaModule,
    SaudeModule,
  ],
})
export class AppModule {}
