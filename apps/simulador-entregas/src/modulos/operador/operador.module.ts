import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import cookieParser from 'cookie-parser'

import { PedidosModule } from '../pedidos/pedidos.module.js'
import { GuardaDaSessao, GuardaDeOrigem } from './guardas.js'
import { PainelController } from './painel.controller.js'
import { PainelService } from './painel.service.js'
import { SessaoController } from './sessao.controller.js'
import { SessaoService } from './sessao.service.js'

// O limite só vale onde o @UseGuards(ThrottlerGuard) é posto: o login (ADR-012)
@Module({
  imports: [PedidosModule, ThrottlerModule.forRoot([{ ttl: 15 * 60 * 1000, limit: 10 }])],
  controllers: [SessaoController, PainelController],
  providers: [SessaoService, PainelService, GuardaDaSessao, GuardaDeOrigem],
})
export class OperadorModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Só as rotas do painel leem cookie: a API do provedor não usa nenhum
    consumer.apply(cookieParser()).forRoutes('operador')
  }
}
