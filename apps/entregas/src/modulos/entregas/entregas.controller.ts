import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common'
import {
  MENSAGEM_DE_COTACAO_INVALIDA,
  MENSAGEM_DE_PEDIDO_INVALIDO,
  cotacaoDaEntrega,
  pedidoDaEntrega,
  type CotacaoDaEntrega,
  type PedidoDaEntrega,
  type RespostaDaCotacaoDaEntrega,
  type RespostaDaEntrega,
} from '@elos/contratos'

import { validar } from '../../compartilhado/erros/validar.js'
import { EntregasService } from './entregas.service.js'

@Controller()
export class EntregasController {
  constructor(private readonly entregas: EntregasService) {}

  @Get('saude')
  saude(): { situacao: 'ok' } {
    return { situacao: 'ok' }
  }

  @Post('cotacoes')
  @HttpCode(200)
  cotar(
    @Body({ schema: cotacaoDaEntrega, pipes: [validar(MENSAGEM_DE_COTACAO_INVALIDA)] })
    corpo: CotacaoDaEntrega,
  ): Promise<RespostaDaCotacaoDaEntrega> {
    return this.entregas.cotar(corpo)
  }

  @Post('entregas')
  @HttpCode(200)
  pedir(
    @Body({ schema: pedidoDaEntrega, pipes: [validar(MENSAGEM_DE_PEDIDO_INVALIDO)] })
    corpo: PedidoDaEntrega,
  ): Promise<RespostaDaEntrega> {
    return this.entregas.pedir(corpo)
  }
}
