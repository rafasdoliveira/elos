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
  aceiteDoConvite,
  conviteDeAdmin,
  type AceiteDoConvite,
  type Administrador,
  type ConviteDeAdmin,
} from '@elos/contratos'
import { Throttle } from '@nestjs/throttler'

import { Perfis, Publica, SessaoAtual } from '../../compartilhado/sessao/decoradores.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { AdminsService } from './admins.service.js'

const UMA_HORA_MS = 60 * 60 * 1000
const validar = new StandardSchemaValidationPipe({ transform: true })

// Só o admin convida, vê e desativa administradores (SPEC-009, CA-16)
@Controller('admins')
@Perfis('admin')
export class AdminsController {
  constructor(private readonly admins: AdminsService) {}

  @Get()
  listar(@SessaoAtual() sessao: Sessao): Promise<Administrador[]> {
    return this.admins.listar(sessao)
  }

  @Post('convites')
  convidar(
    @Body({ schema: conviteDeAdmin, pipes: [validar] }) dados: ConviteDeAdmin,
    @SessaoAtual() sessao: Sessao,
  ): Promise<Administrador> {
    return this.admins.convidar(dados.email, sessao)
  }

  @Post(':id/desativacao')
  @HttpCode(204)
  desativar(@Param('id') id: string, @SessaoAtual() sessao: Sessao): Promise<void> {
    return this.admins.desativar(id, sessao)
  }
}

// Em /auth, com as outras rotas de quem ainda não entrou; sem sessão, com limite por IP (CA-9)
@Controller('auth')
export class ConvitesController {
  constructor(private readonly admins: AdminsService) {}

  @Post('aceitar-convite')
  @Publica()
  @HttpCode(204)
  @Throttle({
    default: {
      limit: 5,
      ttl: UMA_HORA_MS,
      generateKey: (_ctx: unknown, ip: string) => `aceitar-convite-${ip}`,
    },
  })
  aceitarConvite(
    @Body({ schema: aceiteDoConvite, pipes: [validar] }) dados: AceiteDoConvite,
  ): Promise<void> {
    return this.admins.aceitarConvite(dados)
  }
}
