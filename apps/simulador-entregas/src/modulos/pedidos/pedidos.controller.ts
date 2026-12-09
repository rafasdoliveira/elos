import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common'
import {
  MENSAGEM_DE_PEDIDO_INVALIDO,
  novoPedidoDeEntrega,
  type NovoPedidoDeEntrega,
  type RespostaDoPedidoDeEntrega,
} from '@elos/contratos'
import type { Response } from 'express'

import { validar } from '../../compartilhado/erros/validar.js'
import { PedidosService } from './pedidos.service.js'

// O id do pedido só vai à linha de log da requisição (locals) depois de conferido no banco: o da URL
// pode ser um texto qualquer
@Controller('pedidos')
export class PedidosController {
  constructor(private readonly pedidos: PedidosService) {}

  @Post()
  async criar(
    @Body({ schema: novoPedidoDeEntrega, pipes: [validar(MENSAGEM_DE_PEDIDO_INVALIDO)] })
    corpo: NovoPedidoDeEntrega,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<RespostaDoPedidoDeEntrega> {
    const { pedido, novo } = await this.pedidos.criar(corpo, new Date())
    resposta.locals.pedidoId = pedido.id
    if (!novo) resposta.status(HttpStatus.OK)
    return pedido
  }

  @Get(':id')
  async consultar(
    @Param('id') id: string,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<RespostaDoPedidoDeEntrega> {
    const pedido = await this.pedidos.consultar(id)
    resposta.locals.pedidoId = pedido.id
    return pedido
  }

  @Post(':id/cancelamento')
  @HttpCode(HttpStatus.OK)
  async cancelar(
    @Param('id') id: string,
    @Res({ passthrough: true }) resposta: Response,
  ): Promise<RespostaDoPedidoDeEntrega> {
    const pedido = await this.pedidos.consultar(id)
    resposta.locals.pedidoId = pedido.id
    return this.pedidos.cancelar(pedido.id, new Date())
  }
}
