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
  corpoDaRetiradaNaApi,
  type ChegadaDoDoador,
  type EntregaDoDoador,
  novaOferta,
  type CorpoDaRetiradaNaApi,
  type NovaOferta,
  type OfertaDoDoador,
  type RespostaDaOferta,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { OfertasService } from './ofertas.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só o estabelecimento doador publica e acompanha as próprias ofertas (SPEC-007 e SPEC-008)
@Controller('ofertas')
@Perfis('empresa')
export class OfertasController {
  constructor(private readonly ofertas: OfertasService) {}

  @Post()
  publicar(
    @Body({ schema: novaOferta, pipes: [validar] }) oferta: NovaOferta,
    @SessaoAtual() sessao: Sessao,
  ): Promise<RespostaDaOferta> {
    return this.ofertas.publicar(oferta, sessao)
  }

  @Get()
  listar(@SessaoAtual() sessao: Sessao): Promise<OfertaDoDoador[]> {
    return this.ofertas.listar(sessao)
  }

  // "Entregas e retiradas" do doador (SPEC-028)
  @Get('chegadas')
  chegadas(@SessaoAtual() sessao: Sessao): Promise<ChegadaDoDoador[]> {
    return this.ofertas.chegadas(sessao)
  }

  @Get(':id/entrega')
  entrega(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<EntregaDoDoador> {
    return this.ofertas.entrega(id, sessao)
  }

  @Post(':id/retirada')
  @HttpCode(204)
  confirmarRetirada(
    @Param('id') id: string,
    @Body({ schema: corpoDaRetiradaNaApi, pipes: [validar] }) corpo: CorpoDaRetiradaNaApi,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.ofertas.confirmarRetirada(id, corpo.codigo, sessao)
  }

  @Post(':id/cancelamento')
  @HttpCode(204)
  cancelar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.ofertas.cancelar(id, sessao)
  }
}
