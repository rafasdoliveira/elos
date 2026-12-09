import {
  Body,
  Controller,
  HttpCode,
  Post,
  StandardSchemaValidationPipe,
  UseGuards,
} from '@nestjs/common'
import {
  cadastroDeInstituicao,
  type CadastroDeInstituicao,
  type RespostaDoCadastroDeInstituicao,
} from '@elos/contratos'

import { LimiteDeCadastros } from '../../compartilhado/limites/limite-de-cadastros.js'
import { Publica } from '../../compartilhado/sessao/decoradores.js'
import { InstituicoesService } from './instituicoes.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Rota pública: quem se cadastra ainda não tem conta (ADR-012). O limite por IP é somado ao do
// cadastro de doador (SPEC-004, CA-26)
@Controller('instituicoes')
@Publica()
export class InstituicoesController {
  constructor(private readonly instituicoes: InstituicoesService) {}

  @Post()
  @HttpCode(201)
  @UseGuards(LimiteDeCadastros)
  cadastrar(
    @Body({ schema: cadastroDeInstituicao, pipes: [validar] }) dados: CadastroDeInstituicao,
  ): Promise<RespostaDoCadastroDeInstituicao> {
    return this.instituicoes.cadastrar(dados)
  }
}
