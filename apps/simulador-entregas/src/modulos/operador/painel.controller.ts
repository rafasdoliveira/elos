import { Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common'
import type { DetalheDoPedidoDoOperador, PedidosDoOperador } from '@elos/contratos'

import { SemChaveDeApi } from '../../compartilhado/acesso/rota-do-operador.js'
import { GuardaDaSessao, GuardaDeOrigem } from './guardas.js'
import { PainelService } from './painel.service.js'

function paraPular(valor: string | undefined): number {
  const numero = Number(valor)
  return Number.isInteger(numero) && numero > 0 ? numero : 0
}

@Controller('operador')
@SemChaveDeApi()
@UseGuards(GuardaDeOrigem, GuardaDaSessao)
export class PainelController {
  constructor(private readonly painel: PainelService) {}

  @Get('pedidos')
  listar(@Query('pular') pular?: string): Promise<PedidosDoOperador> {
    return this.painel.listar(paraPular(pular))
  }

  @Get('pedidos/:id')
  detalhe(@Param('id') id: string): Promise<DetalheDoPedidoDoOperador> {
    return this.painel.detalhe(id)
  }

  @Post('pedidos/:id/avanco')
  @HttpCode(200)
  avancar(@Param('id') id: string): Promise<DetalheDoPedidoDoOperador> {
    return this.painel.avancar(id, new Date())
  }

  @Post('pedidos/:id/sem-entregador')
  @HttpCode(200)
  semEntregador(@Param('id') id: string): Promise<DetalheDoPedidoDoOperador> {
    return this.painel.semEntregador(id, new Date())
  }

  @Post('pedidos/:id/cancelamento')
  @HttpCode(200)
  cancelar(@Param('id') id: string): Promise<DetalheDoPedidoDoOperador> {
    return this.painel.cancelar(id, new Date())
  }

  @Post('avisos/:id/reenvio')
  @HttpCode(200)
  reenviar(@Param('id') id: string): Promise<DetalheDoPedidoDoOperador> {
    return this.painel.reenviar(id, new Date())
  }
}
