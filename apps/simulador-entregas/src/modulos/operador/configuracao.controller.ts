import { Body, Controller, Get, HttpCode, Put, UseGuards } from '@nestjs/common'
import {
  configuracaoDaSimulacao,
  type ConfiguracaoDaSimulacao,
  MENSAGEM_DE_CONFIGURACAO_INVALIDA,
  type RespostaDaConfiguracao,
} from '@elos/contratos'

import { SemChaveDeApi } from '../../compartilhado/acesso/rota-do-operador.js'
import { validar } from '../../compartilhado/erros/validar.js'
import { ConfiguracaoService } from '../configuracao/configuracao.service.js'
import { GuardaDaSessao, GuardaDeOrigem } from './guardas.js'

// Tela 6.4 (SPEC-027), com a sessão do operador da SPEC-024
@Controller('operador/configuracao')
@SemChaveDeApi()
@UseGuards(GuardaDeOrigem, GuardaDaSessao)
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
