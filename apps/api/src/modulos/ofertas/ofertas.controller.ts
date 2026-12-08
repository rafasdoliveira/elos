import { Body, Controller, Post, StandardSchemaValidationPipe } from '@nestjs/common'
import { novaOferta, type NovaOferta, type RespostaDaOferta } from '@elos/contratos'

import { Perfis, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { OfertasService } from './ofertas.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só o estabelecimento doador publica oferta (SPEC-007, CA-17)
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
}
