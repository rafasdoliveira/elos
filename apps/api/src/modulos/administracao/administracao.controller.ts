import { Controller, Get, Param, Query, StandardSchemaValidationPipe } from '@nestjs/common'
import {
  filtroDeConexoes,
  filtroDeNecessidades,
  filtroDeOfertas,
  type ConexaoNaAuditoria,
  type DetalheDaAuditoria,
  type FiltroDeConexoes,
  type FiltroDeNecessidades,
  type FiltroDeOfertas,
  type NecessidadeNaAuditoria,
  type OfertaNaAuditoria,
} from '@elos/contratos'

import { Perfis } from '../../compartilhado/sessao/decoradores.js'
import { AdministracaoService } from './administracao.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// A visão do admin sobre ofertas, necessidades e conexões (SPEC-032 e SPEC-033)
@Controller('admin')
@Perfis('admin')
export class AdministracaoController {
  constructor(private readonly administracao: AdministracaoService) {}

  @Get('ofertas')
  listarOfertas(
    @Query({ schema: filtroDeOfertas, pipes: [validar] }) filtros: FiltroDeOfertas,
  ): Promise<OfertaNaAuditoria[]> {
    return this.administracao.listarOfertas(filtros)
  }

  @Get('necessidades')
  listarNecessidades(
    @Query({ schema: filtroDeNecessidades, pipes: [validar] }) filtros: FiltroDeNecessidades,
  ): Promise<NecessidadeNaAuditoria[]> {
    return this.administracao.listarNecessidades(filtros)
  }

  @Get('conexoes')
  listarConexoes(
    @Query({ schema: filtroDeConexoes, pipes: [validar] }) filtros: FiltroDeConexoes,
  ): Promise<ConexaoNaAuditoria[]> {
    return this.administracao.listarConexoes(filtros)
  }

  @Get('conexoes/:id')
  detalhe(@Param('id') id: string): Promise<DetalheDaAuditoria> {
    return this.administracao.detalhe(id)
  }
}
