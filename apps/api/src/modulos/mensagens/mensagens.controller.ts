import { Body, Controller, Get, Param, Post, StandardSchemaValidationPipe } from '@nestjs/common'
import {
  corpoDaMensagemNaApi,
  type CorpoDaMensagemNaApi,
  type MensagemDaConversa,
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
}
