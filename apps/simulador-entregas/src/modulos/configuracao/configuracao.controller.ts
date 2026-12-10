import { Body, Controller, Get, HttpCode, Put, UseGuards } from '@nestjs/common'
import {
  configuracaoDaSimulacao,
  type ConfiguracaoDaSimulacao,
  MENSAGEM_DE_CONFIGURACAO_INVALIDA,
  type RespostaDaConfiguracao,
} from '@elos/contratos'

import { GuardaDoOperador } from '../../compartilhado/acesso/guarda-do-operador.js'
import { validar } from '../../compartilhado/erros/validar.js'
import { ConfiguracaoService } from './configuracao.service.js'

@Controller('operador/configuracao')
@UseGuards(GuardaDoOperador)
export class ConfiguracaoController {
  constructor(private readonly configuracao: ConfiguracaoService) {}

  @Get()
  buscar(): Promise<RespostaDaConfiguracao> {
    return this.configuracao.paraOPainel()
  }

  @Put()
  @HttpCode(204)
  trocar(
    @Body({
      schema: configuracaoDaSimulacao,
      pipes: [validar(MENSAGEM_DE_CONFIGURACAO_INVALIDA)],
    })
    corpo: ConfiguracaoDaSimulacao,
  ): Promise<void> {
    return this.configuracao.trocar(corpo)
  }
}
