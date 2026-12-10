import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  HttpCode,
  Injectable,
  Post,
  StandardSchemaValidationPipe,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import type { Request } from 'express'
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

// Guard, e não conferência no handler: roda antes da validação do corpo, e o aviso sem o token
// responde 401 mesmo com o corpo inválido (CA-15)
@Injectable()
export class TokenDoServicoDeEntregas implements CanActivate {
  constructor(private readonly entregas: ServicoDeEntregas) {}

  canActivate(contexto: ExecutionContext): boolean {
    const requisicao = contexto.switchToHttp().getRequest<Request>()
    if (this.entregas.tokenConfere(requisicao.headers.authorization)) return true
    throw paraQuemUsa(new UnauthorizedException(MENSAGEM_DE_TOKEN_DE_SERVICO_INVALIDO))
  }
}

// Só o serviço de entregas, pela rede interna e com o token de serviço do ambiente (ADR-018,
// SPEC-019 CA-14 e CA-15). Sem sessão de pessoa: o token é a autorização. O nginx da borda não
// encaminha /api/interno
@Controller('interno/entregas')
@Publica()
@UseGuards(TokenDoServicoDeEntregas)
export class EventosDaEntregaController {
  constructor(private readonly propostas: PropostasService) {}

  @Post('eventos')
  @HttpCode(204)
  receber(
    @Body({ schema: eventoDaEntrega, pipes: [validar] }) evento: EventoDaEntrega,
  ): Promise<void> {
    return this.propostas.registrarEvento(evento)
  }
}
