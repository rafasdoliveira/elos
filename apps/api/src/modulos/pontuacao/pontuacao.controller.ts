import { Body, Controller, Get, Put, StandardSchemaValidationPipe } from '@nestjs/common'
import {
  edicaoDaPontuacao,
  type ConfiguracaoDaPontuacao,
  type EdicaoDaPontuacao,
  type MudancaDaPontuacao,
} from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { PontuacaoService } from './pontuacao.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só o admin vê e muda a configuração da conexão (SPEC-021, CA-14)
@Controller('pontuacao')
@Perfis('admin')
export class PontuacaoController {
  constructor(private readonly pontuacao: PontuacaoService) {}

  @Get()
  atual(): Promise<ConfiguracaoDaPontuacao> {
    return this.pontuacao.atual()
  }

  @Put()
  salvar(
    @Body({ schema: edicaoDaPontuacao, pipes: [validar] }) dados: EdicaoDaPontuacao,
    @SessaoAtual() sessao: Sessao,
  ): Promise<ConfiguracaoDaPontuacao> {
    return this.pontuacao.salvar(dados, sessao)
  }

  @Get('historico')
  historico(): Promise<MudancaDaPontuacao[]> {
    return this.pontuacao.historico()
  }
}
