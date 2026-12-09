import { Body, Controller, Post } from '@nestjs/common'
import {
  MENSAGEM_DE_COTACAO_INVALIDA,
  pedidoDeCotacao,
  type PedidoDeCotacao,
  type RespostaDaCotacao,
} from '@elos/contratos'

import { validar } from '../../compartilhado/erros/validar.js'
import { CotacoesService } from './cotacoes.service.js'

@Controller('cotacoes')
export class CotacoesController {
  constructor(private readonly cotacoes: CotacoesService) {}

  @Post()
  cotar(
    @Body({ schema: pedidoDeCotacao, pipes: [validar(MENSAGEM_DE_COTACAO_INVALIDA)] })
    corpo: PedidoDeCotacao,
  ): Promise<RespostaDaCotacao> {
    return this.cotacoes.cotar(corpo, new Date())
  }
}
