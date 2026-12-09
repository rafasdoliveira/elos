import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DE_ADMIN_JA_DESATIVADO,
  MENSAGEM_DE_ADMIN_NAO_ENCONTRADO,
  MENSAGEM_DE_CONTA_DESATIVADA,
  MENSAGEM_DE_CONVITE_INVALIDO,
  MENSAGEM_DE_DESATIVAR_A_SI,
  MENSAGEM_DE_EMAIL_COM_CONTA,
  type AceiteDoConvite,
  type Administrador,
} from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import { PinoLogger } from 'nestjs-pino'

import { Prisma } from '../../generated/prisma/client.js'

import { EnvioDeEmail, type MensagemDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { FORMATO_DE_UUID } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { hashDoToken, novoToken } from '../../compartilhado/sessao/tokens.js'
import { TERMOS_DO_ADMIN } from '../../compartilhado/termos.js'

// 72 horas: dá tempo de abrir o e-mail num fim de semana (SPEC-009, "Riscos e perguntas")
const VALIDADE_DO_CONVITE_MS = 72 * 60 * 60 * 1000

// Outro aceite com o mesmo link passou na frente entre a leitura e a gravação
class Corrida extends Error {}

type Transacao = Parameters<Parameters<PrismaService['$transaction']>[0]>[0]

// Uma desativação por vez: dois admins que se desativam ao mesmo tempo não deixam o Elos sem admin
const TRAVA_DAS_DESATIVACOES = 'admins:desativacao'

// Trava da transação no PostgreSQL, solta no commit ou no rollback
async function travar(tx: Transacao, chave: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chave}))`
}

// O acesso já emitido vale até 15 minutos depois da desativação (SPEC-002); quem foi desativado
// não convida nem desativa nesse intervalo
async function exigirAtivo(tx: Transacao, sessao: Sessao): Promise<void> {
  const conta = await tx.conta.findUnique({
    where: { id: sessao.contaId },
    select: { situacao: true },
  })
  if (conta?.situacao !== 'aprovada') {
    throw paraQuemUsa(new ForbiddenException(MENSAGEM_DE_CONTA_DESATIVADA))
  }
}

function emailJaTemConta() {
  return paraQuemUsa(new ConflictException(MENSAGEM_DE_EMAIL_COM_CONTA))
}

function conviteInvalido() {
  return paraQuemUsa(new BadRequestException(MENSAGEM_DE_CONVITE_INVALIDO))
}

function naoEncontrado() {
  return paraQuemUsa(new NotFoundException(MENSAGEM_DE_ADMIN_NAO_ENCONTRADO))
}

// Pendente: nem usado, nem trocado por um novo, nem vencido (CA-4, CA-7)
function pendente(agora: Date) {
  return { usadoEm: null, substituidoEm: null, expiraEm: { gt: agora } }
}

@Injectable()
export class AdminsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
    private readonly email: EnvioDeEmail,
    private readonly config: ConfigService,
    // PinoLogger direto, como no CadastrosService: não depende da ordem de carga dos módulos
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AdminsService.name)
  }

  // Os admins, das contas mais antigas às mais novas, e depois os convites pendentes (CA-10)
  async listar(sessao: Sessao): Promise<Administrador[]> {
    const agora = new Date()
    const [contas, convites] = await Promise.all([
      this.prisma.conta.findMany({
        where: { perfil: 'admin', situacao: { in: ['aprovada', 'desativada'] } },
        orderBy: { criadaEm: 'asc' },
        select: { id: true, email: true, situacao: true },
      }),
      this.prisma.conviteDeAdmin.findMany({
        where: pendente(agora),
        orderBy: { criadoEm: 'asc' },
        select: { id: true, email: true },
      }),
    ])
    return [
      ...contas.map(({ id, email, situacao }) => ({
        id,
        email,
        situacao: situacao === 'desativada' ? ('desativado' as const) : ('ativo' as const),
        voce: id === sessao.contaId,
      })),
      ...convites.map(({ id, email }) => ({
        id,
        email,
        situacao: 'convite-pendente' as const,
        voce: false,
      })),
    ]
  }

  // Um convite novo para o mesmo e-mail invalida o anterior (CA-4); o e-mail que já tem conta, de
  // qualquer perfil, não recebe convite (CA-3)
  async convidar(email: string, sessao: Sessao): Promise<Administrador> {
    if (await this.prisma.conta.findUnique({ where: { email }, select: { id: true } })) {
      throw emailJaTemConta()
    }
    const agora = new Date()
    const token = novoToken()
    const convite = await this.prisma.$transaction(async (tx) => {
      // Dois convites ao mesmo tempo para o mesmo e-mail: o segundo espera e substitui o primeiro
      await travar(tx, `admins:convite:${email}`)
      await exigirAtivo(tx, sessao)
      await tx.conviteDeAdmin.updateMany({
        where: { email, usadoEm: null, substituidoEm: null },
        data: { substituidoEm: agora },
      })
      return tx.conviteDeAdmin.create({
        data: {
          email,
          hash: hashDoToken(token),
          convidadoPor: sessao.contaId,
          expiraEm: new Date(agora.getTime() + VALIDADE_DO_CONVITE_MS),
        },
        select: { id: true },
      })
    })
    this.registro.registrar({ acao: 'admin.convidado', ...sessao })
    await this.enviar(sessao.contaId, {
      para: email,
      assunto: 'Convite para administrar o Elos',
      texto: `Você foi convidado para administrar o Elos. Para criar o seu acesso, abra o link (válido por 72 horas e uma vez só):\n${this.web()}/convite?token=${token}\n\nSe você não esperava este convite, ignore este e-mail.`,
      sensivel: true,
    })
    return { id: convite.id, email, situacao: 'convite-pendente', voce: false }
  }

  // A conta nasce aprovada e com o e-mail confirmado: o link chegou à caixa do e-mail (CA-6)
  async aceitarConvite({ token, senha }: AceiteDoConvite): Promise<void> {
    const agora = new Date()
    const convite = await this.prisma.conviteDeAdmin.findUnique({
      where: { hash: hashDoToken(token) },
      select: { id: true, email: true, expiraEm: true, usadoEm: true, substituidoEm: true },
    })
    if (
      !convite ||
      convite.usadoEm !== null ||
      convite.substituidoEm !== null ||
      convite.expiraEm <= agora
    ) {
      throw conviteInvalido()
    }
    // A pessoa se cadastrou com o mesmo e-mail depois do convite
    if (
      await this.prisma.conta.findUnique({ where: { email: convite.email }, select: { id: true } })
    ) {
      throw emailJaTemConta()
    }

    const senhaHash = await hash(senha, { type: argon2id })
    let contaId: string
    try {
      contaId = await this.prisma.$transaction(async (tx) => {
        // Condicional: de dois aceites com o mesmo link, só um cria a conta
        const { count } = await tx.conviteDeAdmin.updateMany({
          where: { id: convite.id, ...pendente(agora) },
          data: { usadoEm: agora },
        })
        if (count === 0) throw new Corrida()
        const { id } = await tx.conta.create({
          data: {
            email: convite.email,
            senhaHash,
            perfil: 'admin',
            situacao: 'aprovada',
            emailConfirmadoEm: agora,
            termosAceitosEm: agora,
            versaoDosTermos: TERMOS_DO_ADMIN,
          },
          select: { id: true },
        })
        return id
      })
    } catch (erro) {
      if (erro instanceof Corrida) throw conviteInvalido()
      // O cadastro com o mesmo e-mail chegou entre a conferência e a gravação
      if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
        throw emailJaTemConta()
      }
      throw erro
    }
    this.registro.registrar({ acao: 'admin.convite-aceito', contaId, perfil: 'admin' })
  }

  // A sessão já aberta vale até o acesso vencer; a renovação é revogada aqui (CA-11, CA-13)
  async desativar(id: string, sessao: Sessao): Promise<void> {
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrado()
    if (id === sessao.contaId) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_DESATIVAR_A_SI))
    }
    const conta = await this.prisma.conta.findFirst({
      where: { id, perfil: 'admin' },
      select: { situacao: true },
    })
    if (!conta) throw naoEncontrado()
    const jaDesativado = () => paraQuemUsa(new ConflictException(MENSAGEM_DE_ADMIN_JA_DESATIVADO))
    if (conta.situacao === 'desativada') throw jaDesativado()

    const agora = new Date()
    const desativou = await this.prisma.$transaction(async (tx) => {
      await travar(tx, TRAVA_DAS_DESATIVACOES)
      await exigirAtivo(tx, sessao)
      const { count } = await tx.conta.updateMany({
        where: { id, perfil: 'admin', situacao: 'aprovada' },
        data: { situacao: 'desativada', desativadaPor: sessao.contaId, desativadaEm: agora },
      })
      if (count === 0) return false
      await tx.tokenDeRenovacao.updateMany({
        where: { contaId: id, revogadoEm: null },
        data: { revogadoEm: agora },
      })
      // Os convites que ele mandou e ainda não foram aceitos deixam de valer
      await tx.conviteDeAdmin.updateMany({
        where: { convidadoPor: id, usadoEm: null, substituidoEm: null },
        data: { substituidoEm: agora },
      })
      return true
    })
    if (!desativou) throw jaDesativado()
    this.registro.registrar({ acao: 'admin.desativado', ...sessao })
  }

  private web(): string {
    // || e não ??: WEB_URL vazio no ambiente também usa o padrão, como no AuthService
    return this.config.get<string>('WEB_URL') || 'http://localhost:5173'
  }

  // Falha no envio não desfaz o convite (ADR-015); o admin manda outro. O log leva só o id opaco
  // de quem convidou (ADR-014)
  private async enviar(contaId: string, mensagem: MensagemDeEmail): Promise<void> {
    try {
      await this.email.enviar(mensagem)
    } catch {
      this.logger.error({ acao: 'email.convite.falhou', contaId }, 'email.convite.falhou')
    }
  }
}
