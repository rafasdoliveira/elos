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
  confirmacaoDoValor,
  corpoDoAceite,
  pedidoDeEntregaDaProposta,
  type ConfirmacaoDoValor,
  type CorpoDoAceite,
  type CotacaoDaProposta,
  type PedidoDeEntregaDaProposta,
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

  @Get(':id/cotacao')
  cotacao(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<CotacaoDaProposta> {
    return this.propostas.cotacao(id, sessao)
  }

  @Post(':id/entrega')
  @HttpCode(204)
  pedirEntrega(
    @Param('id') id: string,
    @Body({ schema: pedidoDeEntregaDaProposta, pipes: [validar] }) corpo: PedidoDeEntregaDaProposta,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.propostas.pedirEntrega(id, corpo, sessao)
  }

  @Post(':id/retirada/escolha')
  @HttpCode(204)
  escolherRetirada(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.propostas.escolherRetirada(id, sessao)
  }

  @Post(':id/entrega/retirada')
  @HttpCode(204)
  trocarPorRetirada(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.propostas.trocarPorRetirada(id, sessao)
  }

  @Post(':id/entrega/valor')
  @HttpCode(204)
  confirmarValor(
    @Param('id') id: string,
    @Body({ schema: confirmacaoDoValor, pipes: [validar] }) corpo: ConfirmacaoDoValor,
    @SessaoAtual() sessao: Sessao,
  ): Promise<void> {
    return this.propostas.confirmarValor(id, corpo.valorEmCentavos, sessao)
  }

  @Post(':id/desistencia')
  @HttpCode(204)
  desistir(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.propostas.desistir(id, sessao)
  }

  @Post(':id/recusa')
  @HttpCode(204)
  recusar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.propostas.recusar(id, sessao)
  }
}
