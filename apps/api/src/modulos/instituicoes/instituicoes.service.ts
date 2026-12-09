import { createHash, randomBytes } from 'node:crypto'

import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DE_NATUREZA_RECUSADA,
  naturezaAceita,
  type CadastroDeInstituicao,
  type FrenteDeAtuacao,
  type RespostaDoCadastroDeInstituicao,
} from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import { PinoLogger } from 'nestjs-pino'

import {
  ConsultaDeCnpj,
  type ResultadoDaConsulta,
} from '../../compartilhado/cnpj/consulta-de-cnpj.js'
import {
  MENSAGEM_DE_CNPJ_INEXISTENTE,
  MENSAGEM_DE_CNPJ_JA_CADASTRADO,
  MENSAGEM_DE_EMAIL_EM_USO,
  ativo,
  cnpjJaCadastrado,
  erroDeUnicidade,
  mensagemDeCnpjInativo,
  motivoDaRecusa,
} from '../../compartilhado/cnpj/situacao-do-cnpj.js'
import { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

const TRINTA_MINUTOS_MS = 30 * 60 * 1000
const VALIDADE_DO_LINK_MS = 24 * 60 * 60 * 1000
// PENDENTE: versão dos termos de uso quando o texto existir (SPEC-004, "Pendências de outros times")
const VERSAO_DOS_TERMOS = 'rascunho'

const MOTIVO_DE_NATUREZA_RECUSADA = 'CNPJ não é de associação, fundação ou organização religiosa'

// O enum do banco não aceita hífen
const FRENTE_NO_BANCO = {
  alimentacao: 'alimentacao',
  saude: 'saude',
  'assistencia-social': 'assistencia_social',
} as const satisfies Record<FrenteDeAtuacao, string>

// A natureza jurídica só recusa o CNPJ ativo; inexistente e inativo têm motivo próprio (CA-24)
function motivoDaRecusaDaInstituicao(consulta: ResultadoDaConsulta): string | null {
  const encontrado = ativo(consulta)
  if (encontrado && !naturezaAceita(encontrado.codigoNaturezaJuridica)) {
    return MOTIVO_DE_NATUREZA_RECUSADA
  }
  return motivoDaRecusa(consulta)
}

@Injectable()
export class InstituicoesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly consultaDeCnpj: ConsultaDeCnpj,
    private readonly email: EnvioDeEmail,
    private readonly registro: RegistroDeAcoes,
    private readonly config: ConfigService,
    // PinoLogger direto, como no DoadoresService: não depende da ordem de carga dos módulos
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(InstituicoesService.name)
  }

  async cadastrar(dados: CadastroDeInstituicao): Promise<RespostaDoCadastroDeInstituicao> {
    const email = dados.email.toLowerCase()
    if (await cnpjJaCadastrado(this.prisma, dados.cnpj)) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_CNPJ_JA_CADASTRADO))
    }
    if (await this.prisma.conta.findUnique({ where: { email } })) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_EMAIL_EM_USO))
    }

    const consulta = await this.consultaDeCnpj.consultar(dados.cnpj)
    if (consulta.tipo === 'inexistente') {
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CNPJ_INEXISTENTE))
    }
    if (consulta.tipo === 'encontrado' && !ativo(consulta)) {
      throw paraQuemUsa(new UnprocessableEntityException(mensagemDeCnpjInativo(consulta.situacao)))
    }
    const encontrado = ativo(consulta)
    if (encontrado && !naturezaAceita(encontrado.codigoNaturezaJuridica)) {
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_NATUREZA_RECUSADA))
    }
    if (consulta.tipo === 'indisponivel' && (!dados.razaoSocial || !dados.endereco)) {
      throw paraQuemUsa(new BadRequestException('Preencha a razão social e o endereço.'))
    }

    const agora = new Date()
    const proximaTentativa = encontrado ? null : new Date(agora.getTime() + TRINTA_MINUTOS_MS)
    const razaoSocial = encontrado?.razaoSocial ?? dados.razaoSocial ?? ''
    // Fora da frente de saúde, o responsável técnico é aceito e descartado (CA-13)
    const saude = dados.frente === 'saude'
    const token = randomBytes(32).toString('base64url')

    let contaId: string
    try {
      const conta = await this.prisma.conta.create({
        data: {
          email,
          senhaHash: await hash(dados.senha, { type: argon2id }),
          perfil: 'instituicao',
          situacao: 'pendente',
          emailConfirmadoEm: null,
          termosAceitosEm: agora,
          versaoDosTermos: VERSAO_DOS_TERMOS,
          instituicao: {
            create: {
              cnpj: dados.cnpj,
              razaoSocial,
              responsavel: dados.responsavel,
              endereco: encontrado?.endereco ?? dados.endereco ?? '',
              cep: encontrado?.cep ?? null,
              frente: FRENTE_NO_BANCO[dados.frente],
              responsavelTecnico: saude ? (dados.responsavelTecnico?.trim() ?? null) : null,
              registroNoConselho: saude ? (dados.registroNoConselho?.trim() ?? null) : null,
              consulta: encontrado ? 'feita' : 'pendente',
              situacaoCadastral: encontrado?.situacao ?? null,
              codigoNaturezaJuridica: encontrado?.codigoNaturezaJuridica ?? null,
              consultadoEm: encontrado ? agora : null,
              proximaTentativa,
            },
          },
          tokensDeConfirmacao: {
            create: {
              hash: createHash('sha256').update(token).digest('hex'),
              expiraEm: new Date(agora.getTime() + VALIDADE_DO_LINK_MS),
            },
          },
        },
      })
      contaId = conta.id
    } catch (erro) {
      // Dois envios ao mesmo tempo passam pelas conferências acima; o índice único da tabela decide
      if (!erroDeUnicidade(erro)) throw erro
      const cnpjEmUso = await cnpjJaCadastrado(this.prisma, dados.cnpj)
      throw paraQuemUsa(
        new ConflictException(
          cnpjEmUso ? MENSAGEM_DE_CNPJ_JA_CADASTRADO : MENSAGEM_DE_EMAIL_EM_USO,
        ),
      )
    }

    this.registro.registrar({ acao: 'cadastro.recebido', contaId, perfil: 'instituicao' })
    await this.enviarConfirmacao(contaId, email, token)

    return proximaTentativa
      ? { razaoSocial, consulta: 'pendente', proximaTentativa: proximaTentativa.toISOString() }
      : { razaoSocial, consulta: 'feita' }
  }

  // Chamado pelo agendador (consultas-pendentes.ts). O cadastro que o admin já decidiu fica de fora
  async tentarConsultasPendentes(): Promise<void> {
    const agora = new Date()
    const pendentes = await this.prisma.instituicao.findMany({
      where: {
        consulta: 'pendente',
        proximaTentativa: { lte: agora },
        conta: { situacao: 'pendente' },
      },
      include: { conta: { select: { email: true } } },
    })

    for (const instituicao of pendentes) {
      const consulta = await this.consultaDeCnpj.consultar(instituicao.cnpj)
      if (consulta.tipo === 'indisponivel') {
        await this.prisma.instituicao.update({
          where: { id: instituicao.id },
          data: { proximaTentativa: new Date(agora.getTime() + TRINTA_MINUTOS_MS) },
        })
        continue
      }

      const motivo = motivoDaRecusaDaInstituicao(consulta)
      const encontrado = ativo(consulta)
      await this.prisma.instituicao.update({
        where: { id: instituicao.id },
        data: {
          consulta: 'feita',
          consultadoEm: agora,
          proximaTentativa: null,
          ...(consulta.tipo === 'encontrado' && {
            situacaoCadastral: consulta.situacao,
            codigoNaturezaJuridica: consulta.codigoNaturezaJuridica,
          }),
          // CA-23: razão social e endereço passam a ser os da consulta
          ...(!motivo &&
            encontrado && {
              razaoSocial: encontrado.razaoSocial,
              endereco: encontrado.endereco,
              cep: encontrado.cep,
            }),
        },
      })
      if (!motivo) continue

      // Só se a conta ainda está pendente: o admin pode ter decidido durante a consulta
      const { count } = await this.prisma.conta.updateMany({
        where: { id: instituicao.contaId, situacao: 'pendente' },
        data: { situacao: 'recusada', motivoDaRecusa: motivo },
      })
      if (count === 0) continue
      this.registro.registrar({
        acao: 'cadastro.recusado',
        contaId: instituicao.contaId,
        perfil: 'instituicao',
      })
      await this.enviar(instituicao.contaId, 'email.recusa.falhou', {
        para: instituicao.conta.email,
        assunto: 'Cadastro não aprovado no Elos',
        texto: `O cadastro da sua instituição não foi aprovado. Motivo: ${motivo}.`,
      })
    }
  }

  private enviarConfirmacao(contaId: string, para: string, token: string): Promise<void> {
    const web = this.config.get<string>('WEB_URL') ?? 'http://localhost:5173'
    return this.enviar(contaId, 'email.confirmacao.falhou', {
      para,
      assunto: 'Confirme seu e-mail no Elos',
      texto: `Para confirmar o e-mail de acesso, abra o link (válido por 24 horas e uma vez só): ${web}/confirmar-email?token=${token}`,
    })
  }

  // Falha no envio não desfaz a ação (ADR-015); o log leva só o id opaco da conta (ADR-014)
  private async enviar(
    contaId: string,
    acaoDaFalha: string,
    mensagem: Parameters<EnvioDeEmail['enviar']>[0],
  ): Promise<void> {
    try {
      await this.email.enviar(mensagem)
    } catch {
      this.logger.error({ acao: acaoDaFalha, contaId }, acaoDaFalha)
    }
  }
}
