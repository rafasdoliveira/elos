import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'

import { AcessoModule } from './compartilhado/acesso/acesso.module.js'
import { LogsModule } from './compartilhado/logs/logs.module.js'
import { PrismaModule } from './compartilhado/prisma/prisma.module.js'
import { CotacoesModule } from './modulos/cotacoes/cotacoes.module.js'
import { OperadorModule } from './modulos/operador/operador.module.js'
import { PedidosModule } from './modulos/pedidos/pedidos.module.js'
import { WebhooksModule } from './modulos/webhooks/webhooks.module.js'

@Module({
  imports: [
    // O .env fica na raiz do monorepo; no CI e nos servidores as variáveis vêm do ambiente
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env'] }),
    LogsModule,
    PrismaModule,
    AcessoModule,
    ScheduleModule.forRoot(),
    CotacoesModule,
    PedidosModule,
    WebhooksModule,
    OperadorModule,
  ],
})
export class AppModule {}
