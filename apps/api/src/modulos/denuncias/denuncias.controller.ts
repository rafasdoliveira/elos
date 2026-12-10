import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common'
import {
  encerramentoDaDenuncia,
  situacaoDaDenuncia,
  type DenunciaNaLista,
  type DetalheDaDenuncia,
  type EncerramentoDaDenuncia,
  type SituacaoDaDenuncia,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { DenunciasService } from './denuncias.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só o admin analisa as denúncias (SPEC-022, CA-15)
@Controller('denuncias')
@Perfis('admin')
export class DenunciasController {
  constructor(private readonly denuncias: DenunciasService) {}

  @Get()
  listar(
    @Query('situacao', { schema: situacaoDaDenuncia, pipes: [validar] })
    situacao: SituacaoDaDenuncia,
  ): Promise<DenunciaNaLista[]> {
    return this.denuncias.listar(situacao)
  }

  @Get(':id')
  detalhe(@Param('id') id: string): Promise<DetalheDaDenuncia> {
    return this.denuncias.detalhe(id)
  }

  @Post(':id/encerramento')
  @HttpCode(200)
  encerrar(
    @Param('id') id: string,
    @Body({ schema: encerramentoDaDenuncia, pipes: [validar] }) dados: EncerramentoDaDenuncia,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.denuncias.encerrar(id, dados, sessao)
  }
}
