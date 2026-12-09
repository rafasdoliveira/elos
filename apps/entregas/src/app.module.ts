import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'

import { AcessoModule } from './compartilhado/acesso/acesso.module.js'
import { LogsModule } from './compartilhado/logs/logs.module.js'
import { PrismaModule } from './compartilhado/prisma/prisma.module.js'
import { EntregasModule } from './modulos/entregas/entregas.module.js'

@Module({
  imports: [
    // O .env fica na raiz do monorepo; no CI e nos servidores as variáveis vêm do ambiente
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env'] }),
    LogsModule,
    PrismaModule,
    AcessoModule,
    ScheduleModule.forRoot(),
    EntregasModule,
  ],
})
export class AppModule {}
