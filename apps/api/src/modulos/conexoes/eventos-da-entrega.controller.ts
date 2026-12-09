import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  StandardSchemaValidationPipe,
  UnauthorizedException,
} from '@nestjs/common'
import {
  MENSAGEM_DE_TOKEN_DE_SERVICO_INVALIDO,
  eventoDaEntrega,
  type EventoDaEntrega,
} from '@elos/contratos'

import { ServicoDeEntregas } from '../../compartilhado/entregas/servico-de-entregas.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { Publica } from '../../compartilhado/sessao/decoradores.js'
import { PropostasService } from './propostas.service.js'

const validar = new StandardSchemaValidationPipe({ transform: true })

// Só o serviço de entregas, pela rede interna e com o token de serviço do ambiente (ADR-018,
// SPEC-019 CA-14 e CA-15). Sem sessão de pessoa: o token é a autorização. O nginx da borda não
// encaminha /api/interno
@Controller('interno/entregas')
@Publica()
export class EventosDaEntregaController {
  constructor(
    private readonly entregas: ServicoDeEntregas,
    private readonly propostas: PropostasService,
  ) {}

  @Post('eventos')
  @HttpCode(204)
  async receber(
    @Headers('authorization') authorization: string | undefined,
    @Body({ schema: eventoDaEntrega, pipes: [validar] }) evento: EventoDaEntrega,
  ): Promise<void> {
    if (!this.entregas.tokenConfere(authorization)) {
      throw paraQuemUsa(new UnauthorizedException(MENSAGEM_DE_TOKEN_DE_SERVICO_INVALIDO))
    }
    await this.propostas.registrarEvento(evento)
  }
}
