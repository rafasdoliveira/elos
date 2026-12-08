import { createHash, randomBytes } from 'node:crypto'

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import {
  MENSAGEM_DE_EMAIL_NAO_CONFIRMADO,
  type Entrada,
  type NovaSenha,
  type Perfil,
} from '@elos/contratos'
import { argon2id, hash, verify } from 'argon2'
import { PinoLogger } from 'nestjs-pino'

import { EnvioDeEmail, type MensagemDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import {
  VALIDADE_DA_RENOVACAO_MS,
  VALIDADE_DO_ACESSO_S,
} from '../../compartilhado/sessao/cookies.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

const VALIDADE_DA_CONFIRMACAO_MS = 24 * 60 * 60 * 1000
const VALIDADE_DA_NOVA_SENHA_MS = 60 * 60 * 1000

const MENSAGEM_DE_CREDENCIAIS = 'E-mail ou senha incorretos.'
const MENSAGEM_DE_LINK_DE_CONFIRMACAO = 'Este link expirou ou já foi usado.'
const MENSAGEM_DE_LINK_DE_NOVA_SENHA = 'Este link expirou ou já foi usado. Peça um novo.'

export interface SessaoAberta {
  perfil: Perfil
  acesso: string
  renovacao: string
}

function novoToken(): string {
  return randomBytes(32).toString('base64url')
}

function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function valido(
  token: { expiraEm: Date } & ({ usadoEm: Date | null } | { revogadoEm: Date | null }),
) {
  const usado = 'usadoEm' in token ? token.usadoEm : token.revogadoEm
  return usado === null && token.expiraEm > new Date()
}

@Injectable()
export class AuthService {
  // Conferido quando o e-mail não tem conta, para a resposta levar o mesmo tempo da senha errada
  private hashSemConta: Promise<string> | undefined

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly email: EnvioDeEmail,
    private readonly registro: RegistroDeAcoes,
    private readonly config: ConfigService,
    // PinoLogger direto: ver o comentário em DoadoresService
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AuthService.name)
  }

  async entrar({ email, senha }: Entrada): Promise<SessaoAberta> {
    const conta = await this.prisma.conta.findUnique({ where: { email } })
    this.hashSemConta ??= hash(novoToken(), { type: argon2id })
    const senhaCerta = await verify(conta?.senhaHash ?? (await this.hashSemConta), senha)

    if (!conta || !senhaCerta) {
      if (conta) this.registrar('sessao.recusada', conta)
      else this.registro.registrarSemConta('sessao.recusada')
      throw paraQuemUsa(new UnauthorizedException(MENSAGEM_DE_CREDENCIAIS))
    }
    // O motivo só aparece depois da senha certa: sem ela, a resposta não diz se o e-mail tem conta
    const recusa = this.motivoParaNaoEntrar(conta)
    if (recusa) {
      this.registrar('sessao.recusada', conta)
      throw paraQuemUsa(new ForbiddenException(recusa))
    }

    this.registrar('sessao.iniciada', conta)
    return this.abrirSessao(conta)
  }

  async renovar(token: string | undefined): Promise<SessaoAberta> {
    if (!token) throw new UnauthorizedException()
    const atual = await this.prisma.tokenDeRenovacao.findUnique({
      where: { hash: hashDoToken(token) },
      include: { conta: { select: { id: true, perfil: true, situacao: true } } },
    })
    if (!atual || atual.revogadoEm !== null || atual.expiraEm <= new Date()) {
      throw new UnauthorizedException()
    }
    if (atual.trocadoEm !== null) return this.recusarReuso(atual.conta)

    const { count } = await this.prisma.tokenDeRenovacao.updateMany({
      where: { id: atual.id, trocadoEm: null, revogadoEm: null },
      data: { trocadoEm: new Date() },
    })
    // Outra requisição trocou o mesmo token entre a leitura e a troca: também é reuso
    if (count === 0) return this.recusarReuso(atual.conta)
    if (atual.conta.situacao !== 'aprovada') throw new UnauthorizedException()

    return this.abrirSessao(atual.conta)
  }

  async sair(sessao: Sessao): Promise<void> {
    await this.revogarSessoes(sessao.contaId)
    this.registro.registrar({ acao: 'sessao.encerrada', ...sessao })
  }

  async confirmarEmail(token: string): Promise<void> {
    const confirmacao = await this.prisma.tokenDeConfirmacao.findUnique({
      where: { hash: hashDoToken(token) },
      include: { conta: { select: { id: true, perfil: true } } },
    })
    if (!confirmacao || !valido(confirmacao)) {
      throw paraQuemUsa(new BadRequestException(MENSAGEM_DE_LINK_DE_CONFIRMACAO))
    }

    const agora = new Date()
    await this.prisma.$transaction([
      this.prisma.tokenDeConfirmacao.updateMany({
        where: { id: confirmacao.id, usadoEm: null },
        data: { usadoEm: agora },
      }),
      this.prisma.conta.update({
        where: { id: confirmacao.contaId },
        data: { emailConfirmadoEm: agora },
      }),
    ])
    this.registrar('email.confirmado', confirmacao.conta)
  }

  // A resposta é a mesma com ou sem conta (CA-18): só o e-mail enviado muda
  async reenviarConfirmacao(email: string): Promise<void> {
    const conta = await this.prisma.conta.findUnique({ where: { email } })
    if (!conta || conta.emailConfirmadoEm !== null) return

    const agora = new Date()
    const token = novoToken()
    await this.prisma.$transaction([
      this.prisma.tokenDeConfirmacao.updateMany({
        where: { contaId: conta.id, usadoEm: null },
        data: { usadoEm: agora },
      }),
      this.prisma.tokenDeConfirmacao.create({
        data: {
          contaId: conta.id,
          hash: hashDoToken(token),
          expiraEm: new Date(agora.getTime() + VALIDADE_DA_CONFIRMACAO_MS),
        },
      }),
    ])
    await this.enviar(conta.id, 'email.confirmacao.falhou', {
      para: email,
      assunto: 'Confirme seu e-mail no Elos',
      texto: `Para confirmar o e-mail de acesso, abra o link (válido por 24 horas e uma vez só): ${this.web()}/confirmar-email?token=${token}`,
    })
  }

  // Igual ao reenvio: a resposta não diz se o e-mail tem conta (ADR-012)
  async recuperarSenha(email: string): Promise<void> {
    const conta = await this.prisma.conta.findUnique({ where: { email } })
    if (!conta) return

    const token = novoToken()
    await this.prisma.tokenDeNovaSenha.create({
      data: {
        contaId: conta.id,
        hash: hashDoToken(token),
        expiraEm: new Date(Date.now() + VALIDADE_DA_NOVA_SENHA_MS),
      },
    })
    await this.enviar(conta.id, 'email.nova-senha.falhou', {
      para: email,
      assunto: 'Crie uma nova senha no Elos',
      texto: `Para criar uma nova senha, abra o link (válido por 1 hora e uma vez só):\n${this.web()}/nova-senha?token=${token}\n\nSe você não pediu, ignore este e-mail.`,
      sensivel: true,
    })
  }

  async definirNovaSenha({ token, senha }: NovaSenha): Promise<void> {
    const pedido = await this.prisma.tokenDeNovaSenha.findUnique({
      where: { hash: hashDoToken(token) },
      include: { conta: { select: { id: true, perfil: true, emailConfirmadoEm: true } } },
    })
    if (!pedido || !valido(pedido)) {
      throw paraQuemUsa(new BadRequestException(MENSAGEM_DE_LINK_DE_NOVA_SENHA))
    }

    const agora = new Date()
    // A marcação condicional garante o uso único: de duas requisições com o mesmo link, só uma passa
    const { count } = await this.prisma.tokenDeNovaSenha.updateMany({
      where: { id: pedido.id, usadoEm: null },
      data: { usadoEm: agora },
    })
    if (count === 0) throw paraQuemUsa(new BadRequestException(MENSAGEM_DE_LINK_DE_NOVA_SENHA))

    const senhaHash = await hash(senha, { type: argon2id })
    await this.prisma.$transaction([
      // Os outros links de nova senha da conta deixam de valer com a troca
      this.prisma.tokenDeNovaSenha.updateMany({
        where: { contaId: pedido.contaId, usadoEm: null },
        data: { usadoEm: agora },
      }),
      this.prisma.conta.update({
        where: { id: pedido.contaId },
        // O link chegou à caixa do e-mail: isso também confirma o e-mail (CA-23)
        data: {
          senhaHash,
          ...(pedido.conta.emailConfirmadoEm === null && { emailConfirmadoEm: agora }),
        },
      }),
      this.prisma.tokenDeRenovacao.updateMany({
        where: { contaId: pedido.contaId, revogadoEm: null },
        data: { revogadoEm: agora },
      }),
    ])
    this.registrar('senha.trocada', pedido.conta)
  }

  // O controller responde sem esperar: com ou sem conta, a resposta leva o mesmo tempo (ADR-012)
  semEsperar(trabalho: Promise<void>, acaoDaFalha: string): void {
    trabalho.catch(() => this.logger.error({ acao: acaoDaFalha }, acaoDaFalha))
  }

  private motivoParaNaoEntrar(conta: {
    emailConfirmadoEm: Date | null
    situacao: string
    motivoDaRecusa: string | null
  }): string | null {
    if (conta.emailConfirmadoEm === null) return MENSAGEM_DE_EMAIL_NAO_CONFIRMADO
    if (conta.situacao === 'pendente') {
      return 'Seu cadastro está em análise. Você recebe a resposta por e-mail.'
    }
    if (conta.situacao === 'recusada') {
      return `Seu cadastro não foi aprovado. Motivo: ${conta.motivoDaRecusa ?? 'não informado'}`
    }
    return null
  }

  private async abrirSessao(conta: { id: string; perfil: Perfil }): Promise<SessaoAberta> {
    const renovacao = novoToken()
    await this.prisma.tokenDeRenovacao.create({
      data: {
        contaId: conta.id,
        hash: hashDoToken(renovacao),
        expiraEm: new Date(Date.now() + VALIDADE_DA_RENOVACAO_MS),
      },
    })
    const acesso = await this.jwt.signAsync(
      { sub: conta.id, perfil: conta.perfil },
      { expiresIn: VALIDADE_DO_ACESSO_S },
    )
    return { perfil: conta.perfil, acesso, renovacao }
  }

  // Token já trocado usado de novo é sinal de que foi copiado: encerra a sessão em todo aparelho
  private async recusarReuso(conta: { id: string; perfil: Perfil }): Promise<never> {
    await this.revogarSessoes(conta.id)
    this.registrar('sessao.revogada', conta)
    throw new UnauthorizedException()
  }

  private async revogarSessoes(contaId: string): Promise<void> {
    await this.prisma.tokenDeRenovacao.updateMany({
      where: { contaId, revogadoEm: null },
      data: { revogadoEm: new Date() },
    })
  }

  private registrar(acao: string, conta: { id: string; perfil: Perfil }): void {
    this.registro.registrar({ acao, contaId: conta.id, perfil: conta.perfil })
  }

  private web(): string {
    return this.config.get<string>('WEB_URL') || 'http://localhost:5173'
  }

  // Falha no envio não desfaz a ação (ADR-015); o log leva só o id opaco da conta (ADR-014)
  private async enviar(contaId: string, acaoDaFalha: string, mensagem: MensagemDeEmail) {
    try {
      await this.email.enviar(mensagem)
    } catch {
      this.logger.error({ acao: acaoDaFalha, contaId }, acaoDaFalha)
    }
  }
}
