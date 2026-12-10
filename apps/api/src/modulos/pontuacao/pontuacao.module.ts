import { Module } from '@nestjs/common'

import { PontuacaoController } from './pontuacao.controller.js'
import { PontuacaoService } from './pontuacao.service.js'

// Exporta o service para a rodada da conexão ler a configuração atual (SPEC-021)
@Module({
  controllers: [PontuacaoController],
  providers: [PontuacaoService],
  exports: [PontuacaoService],
})
export class PontuacaoModule {}
