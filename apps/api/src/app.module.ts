import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { PrismaModule } from './compartilhado/prisma/prisma.module.js'
import { SaudeModule } from './modulos/saude/saude.module.js'

@Module({
  imports: [
    // O .env fica na raiz do monorepo; no CI e em produção as variáveis vêm do ambiente
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env'] }),
    PrismaModule,
    SaudeModule,
  ],
})
export class AppModule {}
