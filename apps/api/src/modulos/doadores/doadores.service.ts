import { createHash, randomBytes } from 'node:crypto'

import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  naturezaAceita,
  type CadastroDeDoador,
  type RespostaDaConsultaDoCnpj,
  type RespostaDoCadastroDeDoador,
} from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import { PinoLogger } from 'nestjs-pino'

import { ConsultaDeCnpj } from '../../compartilhado/cnpj/consulta-de-cnpj.js'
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
// PENDENTE: versão dos termos de uso quando o texto existir (SPEC-001, "Pendências de outros times")
const VERSAO_DOS_TERMOS = 'rascunho'

@Injectable()
export class DoadoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly consultaDeCnpj: ConsultaDeCnpj,
    private readonly email: EnvioDeEmail,
    private readonly registro: RegistroDeAcoes,
    private readonly config: ConfigService,
    // PinoLogger direto, sem @InjectPinoLogger: o decorator só vale para as classes carregadas antes
    // do LoggerModule.forRoot, e este módulo carrega depois
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DoadoresService.name)
  }

  // Com "para instituição", confere também a natureza jurídica (SPEC-004, CA-3)
  async consultarCnpj(cnpj: string, para?: 'instituicao'): Promise<RespostaDaConsultaDoCnpj> {
    if (await cnpjJaCadastrado(this.prisma, cnpj)) return { resultado: 'ja-cadastrado' }
    const consulta = await this.consultaDeCnpj.consultar(cnpj)
    if (consulta.tipo !== 'encontrado') return { resultado: consulta.tipo }
    if (!ativo(consulta)) return { resultado: 'inativo', situacao: consulta.situacao }
    if (para === 'instituicao' && !naturezaAceita(consulta.codigoNaturezaJuridica)) {
      return { resultado: 'natureza-recusada' }
    }
    return { resultado: 'ativo', razaoSocial: consulta.razaoSocial, endereco: consulta.endereco }
  }

  async cadastrar(dados: CadastroDeDoador): Promise<RespostaDoCadastroDeDoador> {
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
    if (consulta.tipo === 'indisponivel' && (!dados.razaoSocial || !dados.endereco)) {
      throw paraQuemUsa(new BadRequestException('Preencha a razão social e o endereço.'))
    }

    const agora = new Date()
    const pendente = consulta.tipo !== 'encontrado'
    const proximaTentativa = pendente ? new Date(agora.getTime() + TRINTA_MINUTOS_MS) : null
    const razaoSocial =
      consulta.tipo === 'encontrado' ? consulta.razaoSocial : (dados.razaoSocial ?? '')
    const token = randomBytes(32).toString('base64url')

    let contaId: string
    try {
      const conta = await this.prisma.conta.create({
        data: {
          email,
          senhaHash: await hash(dados.senha, { type: argon2id }),
          perfil: 'empresa',
          situacao: 'pendente',
          emailConfirmadoEm: null,
          termosAceitosEm: agora,
          versaoDosTermos: VERSAO_DOS_TERMOS,
          doador: {
            create: {
              cnpj: dados.cnpj,
              razaoSocial,
              responsavel: dados.responsavel,
              endereco: consulta.tipo === 'encontrado' ? consulta.endereco : (dados.endereco ?? ''),
              cep: consulta.tipo === 'encontrado' ? consulta.cep : null,
              consulta: pendente ? 'pendente' : 'feita',
              situacaoCadastral: consulta.tipo === 'encontrado' ? consulta.situacao : null,
              codigoNaturezaJuridica:
                consulta.tipo === 'encontrado' ? consulta.codigoNaturezaJuridica : null,
              consultadoEm: pendente ? null : agora,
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
      // Dois envios ao mesmo tempo passam pelas conferências acima; o índice único decide
      if (!erroDeUnicidade(erro)) throw erro
      const cnpjEmUso = await cnpjJaCadastrado(this.prisma, dados.cnpj)
      throw paraQuemUsa(
        new ConflictException(
          cnpjEmUso ? MENSAGEM_DE_CNPJ_JA_CADASTRADO : MENSAGEM_DE_EMAIL_EM_USO,
        ),
      )
    }

    this.registro.registrar({ acao: 'cadastro.recebido', contaId, perfil: 'empresa' })
    await this.enviarConfirmacao(contaId, email, token)

    return pendente
      ? { razaoSocial, consulta: 'pendente', proximaTentativa: proximaTentativa?.toISOString() }
      : { razaoSocial, consulta: 'feita' }
  }

  // Chamado pelo agendador (consultas-pendentes.ts): refaz as consultas que não responderam. O
  // cadastro que o admin já decidiu (SPEC-003) fica de fora: a decisão dele não muda
  async tentarConsultasPendentes(): Promise<void> {
    const agora = new Date()
    const pendentes = await this.prisma.doador.findMany({
      where: {
        consulta: 'pendente',
        proximaTentativa: { lte: agora },
        conta: { situacao: 'pendente' },
      },
      include: { conta: { select: { email: true } } },
    })

    for (const doador of pendentes) {
      const consulta = await this.consultaDeCnpj.consultar(doador.cnpj)
      if (consulta.tipo === 'indisponivel') {
        await this.prisma.doador.update({
          where: { id: doador.id },
          data: { proximaTentativa: new Date(agora.getTime() + TRINTA_MINUTOS_MS) },
        })
        continue
      }

      const encontrado = ativo(consulta)
      await this.prisma.doador.update({
        where: { id: doador.id },
        data: {
          consulta: 'feita',
          consultadoEm: agora,
          proximaTentativa: null,
          ...(consulta.tipo === 'encontrado' && {
            situacaoCadastral: consulta.situacao,
            codigoNaturezaJuridica: consulta.codigoNaturezaJuridica,
          }),
          ...(encontrado && {
            razaoSocial: encontrado.razaoSocial,
            endereco: encontrado.endereco,
            cep: encontrado.cep,
          }),
        },
      })

      const motivo = motivoDaRecusa(consulta)
      if (motivo) {
        // Só se a conta ainda está pendente: o admin pode ter decidido durante a consulta
        const { count } = await this.prisma.conta.updateMany({
          where: { id: doador.contaId, situacao: 'pendente' },
          data: { situacao: 'recusada', motivoDaRecusa: motivo },
        })
        if (count === 0) continue
        this.registro.registrar({
          acao: 'cadastro.recusado',
          contaId: doador.contaId,
          perfil: 'empresa',
        })
        await this.enviar(doador.contaId, 'email.recusa.falhou', {
          para: doador.conta.email,
          assunto: 'Cadastro não aprovado no Elos',
          texto: `O cadastro do seu estabelecimento não foi aprovado. Motivo: ${motivo}.`,
        })
      }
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
