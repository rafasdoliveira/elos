import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  StandardSchemaValidationPipe,
} from '@nestjs/common'
import {
  cadastroDeDoador,
  cnpj,
  type CadastroDeDoador,
  type RespostaDaConsultaDoCnpj,
  type RespostaDoCadastroDeDoador,
} from '@elos/contratos'
import { Throttle } from '@nestjs/throttler'

import { Publica } from '../../compartilhado/sessao/decoradores.js'
import { DoadoresService } from './doadores.service.js'

const UMA_HORA_MS = 60 * 60 * 1000
const UM_MINUTO_MS = 60 * 1000
const validar = new StandardSchemaValidationPipe({ transform: true })

// Rotas públicas: quem se cadastra ainda não tem conta (ADR-012). O limite por IP protege a
// BrasilAPI e o cadastro (SPEC-001, CA-18 e CA-19)
@Controller()
@Publica()
export class DoadoresController {
  constructor(private readonly doadores: DoadoresService) {}

  @Get('cnpj/:cnpj')
  @Throttle({ default: { limit: 10, ttl: UM_MINUTO_MS } })
  consultarCnpj(
    @Param('cnpj', { schema: cnpj, pipes: [validar] }) valor: string,
  ): Promise<RespostaDaConsultaDoCnpj> {
    return this.doadores.consultarCnpj(valor)
  }

  @Post('doadores')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: UMA_HORA_MS } })
  cadastrar(
    @Body({ schema: cadastroDeDoador, pipes: [validar] }) dados: CadastroDeDoador,
  ): Promise<RespostaDoCadastroDeDoador> {
    return this.doadores.cadastrar(dados)
  }
}
