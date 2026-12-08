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
  recusaDeCadastro,
  type CadastroNaFila,
  type DetalheDoCadastro,
  type RecusaDeCadastro,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { CadastrosService } from './cadastros.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Fila e decisão sobre os cadastros: só o admin (SPEC-003, ADR-021)
@Controller('cadastros')
@Perfis('admin')
export class CadastrosController {
  constructor(private readonly cadastros: CadastrosService) {}

  @Get('pendentes')
  fila(): Promise<CadastroNaFila[]> {
    return this.cadastros.fila()
  }

  @Get(':id')
  detalhe(@Param('id') id: string): Promise<DetalheDoCadastro> {
    return this.cadastros.detalhe(id)
  }

  @Post(':id/aprovacao')
  @HttpCode(204)
  aprovar(@Param('id') id: string, @SessaoAtual() admin: Sessao): Promise<void> {
    return this.cadastros.aprovar(id, admin)
  }

  @Post(':id/recusa')
  @HttpCode(204)
  recusar(
    @Param('id') id: string,
    @Body({ schema: recusaDeCadastro, pipes: [validar] }) { motivo }: RecusaDeCadastro,
    @SessaoAtual() admin: Sessao,
  ): Promise<void> {
    return this.cadastros.recusar(id, motivo, admin)
  }
}
