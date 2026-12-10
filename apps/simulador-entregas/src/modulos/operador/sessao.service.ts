import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

import { HttpStatus, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DA_CONFIGURACAO_DO_OPERADOR,
  MENSAGEM_DE_ENTRADA_DO_OPERADOR_RECUSADA,
  type EntradaDoOperador,
} from '@elos/contratos'
import argon2 from 'argon2'
import { PinoLogger } from 'nestjs-pino'

import { ErroDaApi } from '../../compartilhado/erros/erro-da-api.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

export const DURACAO_DA_SESSAO_MS = 8 * 60 * 60 * 1000

// O formato PHC do argon2id: um hash cortado ao copiar faria cada login responder 500
const HASH_ARGON2ID = /^\$argon2id\$v=\d+\$m=\d+,t=\d+,p=\d+\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/

function resumo(valor: string): Buffer {
  return createHash('sha256').update(valor).digest()
}

// O único operador do painel, com usuário e hash da senha do ambiente (SPEC-024, ADR-022)
@Injectable()
export class SessaoService {
  readonly usuario: string
  private readonly hashDaSenha: string

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    this.usuario = config.get<string>('SIMULADOR_OPERADOR_USUARIO')?.trim() ?? ''
    this.hashDaSenha = config.get<string>('SIMULADOR_OPERADOR_SENHA_HASH')?.trim() ?? ''
    if (!this.usuario || !HASH_ARGON2ID.test(this.hashDaSenha)) {
      throw new Error(MENSAGEM_DA_CONFIGURACAO_DO_OPERADOR)
    }
    this.logger.setContext(SessaoService.name)
  }

  // Devolve o token do cookie. O banco guarda só o resumo dele
  async entrar({ usuario, senha }: EntradaDoOperador, agora: Date): Promise<string> {
    const usuarioConfere = timingSafeEqual(resumo(usuario), resumo(this.usuario))
    // A senha é conferida mesmo com o usuário errado: o tempo da resposta não diz qual dos dois errou
    const senhaConfere = await argon2.verify(this.hashDaSenha, senha)
    if (!usuarioConfere || !senhaConfere) {
      this.logger.warn({ acao: 'operador.recusado' }, 'operador.recusado')
      throw new ErroDaApi(HttpStatus.UNAUTHORIZED, MENSAGEM_DE_ENTRADA_DO_OPERADOR_RECUSADA)
    }
    const token = randomBytes(32).toString('base64url')
    await this.prisma.$transaction([
      this.prisma.sessaoDoOperador.deleteMany({ where: { expiraEm: { lte: agora } } }),
      this.prisma.sessaoDoOperador.create({
        data: {
          id: resumo(token).toString('hex'),
          expiraEm: new Date(agora.getTime() + DURACAO_DA_SESSAO_MS),
        },
      }),
    ])
    this.logger.info({ acao: 'operador.entrou' }, 'operador.entrou')
    return token
  }

  async valida(token: string | undefined, agora: Date): Promise<boolean> {
    if (!token) return false
    const sessao = await this.prisma.sessaoDoOperador.findFirst({
      where: { id: resumo(token).toString('hex'), expiraEm: { gt: agora } },
    })
    return sessao !== null
  }

  async sair(token: string | undefined): Promise<void> {
    if (!token) return
    const { count } = await this.prisma.sessaoDoOperador.deleteMany({
      where: { id: resumo(token).toString('hex') },
    })
    if (count > 0) this.logger.info({ acao: 'operador.saiu' }, 'operador.saiu')
  }
}
