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
  corpoDoAceite,
  type CorpoDoAceite,
  type PropostaDaInstituicao,
  type PropostaNaLista,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { PropostasService } from './propostas.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só a instituição vê e responde as próprias propostas (SPEC-011, CA-17)
@Controller('propostas')
@Perfis('instituicao')
export class PropostasController {
  constructor(private readonly propostas: PropostasService) {}

  @Get()
  listar(@SessaoAtual() sessao: Sessao): Promise<PropostaNaLista[]> {
    return this.propostas.listar(sessao)
  }

  @Get(':id')
  buscar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<PropostaDaInstituicao> {
    return this.propostas.buscar(id, sessao)
  }

  @Post(':id/aceite')
  @HttpCode(204)
  aceitar(
    @Param('id') id: string,
    @Body({ schema: corpoDoAceite, pipes: [validar] }) corpo: CorpoDoAceite,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.propostas.aceitar(id, corpo.atendido, sessao)
  }

  @Post(':id/recusa')
  @HttpCode(204)
  recusar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.propostas.recusar(id, sessao)
  }
}
