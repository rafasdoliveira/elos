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
  corpoDaMensagemNaApi,
  novaDenuncia,
  type CorpoDaMensagemNaApi,
  type MensagemDaConversa,
  type NovaDenuncia,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { MensagensService } from './mensagens.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// A instituição chega à conversa pela proposta (SPEC-013, CA-15)
@Controller('propostas/:id/mensagens')
@Perfis('instituicao')
export class MensagensDaPropostaController {
  constructor(private readonly mensagens: MensagensService) {}

  @Get()
  listar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<MensagemDaConversa[]> {
    return this.mensagens.listar({ autor: 'instituicao', propostaId: id }, sessao)
  }

  @Post()
  enviar(
    @Param('id') id: string,
    @Body({ schema: corpoDaMensagemNaApi, pipes: [validar] }) corpo: CorpoDaMensagemNaApi,
    @SessaoAtual() sessao: Sessao,
  ): Promise<MensagemDaConversa> {
    return this.mensagens.enviar({ autor: 'instituicao', propostaId: id }, corpo.texto, sessao)
  }

  // SPEC-022, CA-1
  @Post(':mensagemId/denuncia')
  @HttpCode(201)
  denunciar(
    @Param('id') id: string,
    @Param('mensagemId') mensagemId: string,
    @Body({ schema: novaDenuncia, pipes: [validar] }) dados: NovaDenuncia,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.mensagens.denunciar(
      { autor: 'instituicao', propostaId: id },
      mensagemId,
      dados,
      sessao,
    )
  }
}

// O doador chega à mesma conversa pela oferta (SPEC-013, CA-15)
@Controller('ofertas/:id/mensagens')
@Perfis('empresa')
export class MensagensDaOfertaController {
  constructor(private readonly mensagens: MensagensService) {}

  @Get()
  listar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<MensagemDaConversa[]> {
    return this.mensagens.listar({ autor: 'doador', ofertaId: id }, sessao)
  }

  @Post()
  enviar(
    @Param('id') id: string,
    @Body({ schema: corpoDaMensagemNaApi, pipes: [validar] }) corpo: CorpoDaMensagemNaApi,
    @SessaoAtual() sessao: Sessao,
  ): Promise<MensagemDaConversa> {
    return this.mensagens.enviar({ autor: 'doador', ofertaId: id }, corpo.texto, sessao)
  }

  // SPEC-022, CA-1
  @Post(':mensagemId/denuncia')
  @HttpCode(201)
  denunciar(
    @Param('id') id: string,
    @Param('mensagemId') mensagemId: string,
    @Body({ schema: novaDenuncia, pipes: [validar] }) dados: NovaDenuncia,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.mensagens.denunciar({ autor: 'doador', ofertaId: id }, mensagemId, dados, sessao)
  }
}
