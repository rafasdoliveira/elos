import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common'
import {
  filtroDeNecessidades,
  novaNecessidade,
  type FrenteDaInstituicao,
  type NecessidadeDaInstituicao,
  type NovaNecessidade,
  type SituacaoDaNecessidade,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { NecessidadesService } from './necessidades.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só a instituição registra e acompanha as próprias necessidades (SPEC-006, CA-20)
@Controller('necessidades')
@Perfis('instituicao')
export class NecessidadesController {
  constructor(private readonly necessidades: NecessidadesService) {}

  @Post()
  registrar(
    @Body({ schema: novaNecessidade, pipes: [validar] }) dados: NovaNecessidade,
    @SessaoAtual() sessao: Sessao,
  ): Promise<NecessidadeDaInstituicao> {
    return this.necessidades.registrar(dados, sessao)
  }

  @Get()
  listar(
    @Query('situacao', { schema: filtroDeNecessidades, pipes: [validar] })
    situacao: SituacaoDaNecessidade,
    @SessaoAtual() sessao: Sessao,
  ): Promise<NecessidadeDaInstituicao[]> {
    return this.necessidades.listar(situacao, sessao)
  }

  // Antes do :id, senão "frente" seria lido como um id
  @Get('frente')
  frente(@SessaoAtual() sessao: Sessao): Promise<FrenteDaInstituicao> {
    return this.necessidades.frente(sessao)
  }

  @Get(':id')
  buscar(
    @Param('id') id: string,
    @SessaoAtual() sessao: Sessao,
  ): Promise<NecessidadeDaInstituicao> {
    return this.necessidades.buscar(id, sessao)
  }

  @Put(':id')
  editar(
    @Param('id') id: string,
    @Body({ schema: novaNecessidade, pipes: [validar] }) dados: NovaNecessidade,
    @SessaoAtual() sessao: Sessao,
  ): Promise<NecessidadeDaInstituicao> {
    return this.necessidades.editar(id, dados, sessao)
  }

  @Post(':id/encerramento')
  @HttpCode(204)
  encerrar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.necessidades.encerrar(id, sessao)
  }
}
