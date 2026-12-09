import { Controller, Get } from '@nestjs/common'
import type { ImpactoDaInstituicao, ImpactoDaPlataforma, ImpactoDoDoador } from '@elos/contratos'

import { Perfis, Publica, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { ImpactoService } from './impacto.service.js'

@Controller('impacto')
export class ImpactoController {
  constructor(private readonly impacto: ImpactoService) {}

  // Aberto também a quem não entrou: o cartão fica na tela de entrar (SPEC-014, CA-12)
  @Get()
  @Publica()
  daPlataforma(): Promise<ImpactoDaPlataforma> {
    return this.impacto.daPlataforma()
  }

  // Só o doador vê os próprios números (SPEC-015, CA-7)
  @Get('doador')
  @Perfis('empresa')
  doDoador(@SessaoAtual() sessao: Sessao): Promise<ImpactoDoDoador> {
    return this.impacto.doDoador(sessao)
  }

  // Só a instituição vê o que ela recebeu (SPEC-016, CA-7)
  @Get('instituicao')
  @Perfis('instituicao')
  daInstituicao(@SessaoAtual() sessao: Sessao): Promise<ImpactoDaInstituicao> {
    return this.impacto.daInstituicao(sessao)
  }
}
