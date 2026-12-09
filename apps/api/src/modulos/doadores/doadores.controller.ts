import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  StandardSchemaValidationPipe,
  UseGuards,
} from '@nestjs/common'
import {
  cadastroDeDoador,
  cnpj,
  destinoDaConsulta,
  type CadastroDeDoador,
  type RespostaDaConsultaDoCnpj,
  type RespostaDoCadastroDeDoador,
} from '@elos/contratos'
import { Throttle } from '@nestjs/throttler'

import { LimiteDeCadastros } from '../../compartilhado/limites/limite-de-cadastros.js'
import { Publica } from '../../compartilhado/sessao/decoradores.js'
import { DoadoresService } from './doadores.service.js'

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
    @Query('para', { schema: destinoDaConsulta, pipes: [validar] }) para?: 'instituicao',
  ): Promise<RespostaDaConsultaDoCnpj> {
    return this.doadores.consultarCnpj(valor, para)
  }

  @Post('doadores')
  @HttpCode(201)
  // Limite somado ao do cadastro de instituição (SPEC-004, CA-26)
  @UseGuards(LimiteDeCadastros)
  cadastrar(
    @Body({ schema: cadastroDeDoador, pipes: [validar] }) dados: CadastroDeDoador,
  ): Promise<RespostaDoCadastroDeDoador> {
    return this.doadores.cadastrar(dados)
  }
}
