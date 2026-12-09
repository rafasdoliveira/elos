import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DE_CADASTRO_JA_ANALISADO,
  type CadastroNaFila,
  type DetalheDoCadastro,
} from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import type { Prisma } from '../../generated/prisma/client.js'
import { EnvioDeEmail, type MensagemDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { FRENTE_DO_CONTRATO, type FrenteNoBanco } from '../../compartilhado/frentes.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { contar } from '../../compartilhado/metricas/metricas.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

// Um id fora do formato faria o PostgreSQL recusar a consulta com erro 500
const FORMATO_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Só contas de doador (SPEC-003) e de instituição (SPEC-005) com o e-mail confirmado: um cadastro
// aprovado sem o e-mail confirmado nunca receberia o aviso (SPEC-003, CA-2). O que fica fora da
// fila também não abre nem é decidido pelo id
const NA_FILA = {
  emailConfirmadoEm: { not: null },
  OR: [
    { perfil: 'empresa', doador: { isNot: null } },
    { perfil: 'instituicao', instituicao: { isNot: null } },
  ],
} satisfies Prisma.ContaWhereInput

const DADOS_DO_CADASTRO = {
  razaoSocial: true,
  cnpj: true,
  endereco: true,
  cep: true,
  responsavel: true,
  consulta: true,
  situacaoCadastral: true,
  codigoNaturezaJuridica: true,
  consultadoEm: true,
  proximaTentativa: true,
} as const

const DADOS_DA_INSTITUICAO = {
  ...DADOS_DO_CADASTRO,
  frente: true,
  responsavelTecnico: true,
  registroNoConselho: true,
} as const

// A fila não lê o responsável técnico: só o detalhe o mostra (CA-5)
type Instituicao = {
  frente: FrenteNoBanco
  responsavelTecnico?: string | null
  registroNoConselho?: string | null
}

// A conta tem o cadastro de doador ou o de instituição: a fila e o detalhe tratam os dois iguais
function cadastroDa<D>(conta: { doador: D | null; instituicao: (D & Instituicao) | null }) {
  const { instituicao } = conta
  if (instituicao) {
    return {
      tipo: 'instituicao' as const,
      dados: instituicao,
      frente: FRENTE_DO_CONTRATO[instituicao.frente],
      responsavelTecnico: instituicao.responsavelTecnico ?? null,
      registroNoConselho: instituicao.registroNoConselho ?? null,
    }
  }
  if (!conta.doador) return null
  return {
    tipo: 'doador' as const,
    dados: conta.doador,
    frente: null,
    responsavelTecnico: null,
    registroNoConselho: null,
  }
}

@Injectable()
export class CadastrosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EnvioDeEmail,
    private readonly registro: RegistroDeAcoes,
    private readonly config: ConfigService,
    // PinoLogger direto, como no DoadoresService: não depende da ordem de carga dos módulos
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(CadastrosService.name)
  }

  async fila(): Promise<CadastroNaFila[]> {
    const resumo = { razaoSocial: true, cnpj: true, consulta: true } as const
    const contas = await this.prisma.conta.findMany({
      where: { ...NA_FILA, situacao: 'pendente' },
      orderBy: { criadaEm: 'asc' },
      select: {
        id: true,
        criadaEm: true,
        doador: { select: resumo },
        instituicao: { select: { ...resumo, frente: true } },
      },
    })
    return contas.flatMap((conta) => {
      const cadastro = cadastroDa(conta)
      if (!cadastro) return []
      return [
        {
          id: conta.id,
          razaoSocial: cadastro.dados.razaoSocial,
          cnpj: cadastro.dados.cnpj,
          enviadoEm: conta.criadaEm.toISOString(),
          consulta: cadastro.dados.consulta,
          tipo: cadastro.tipo,
          frente: cadastro.frente,
        },
      ]
    })
  }

  async detalhe(id: string): Promise<DetalheDoCadastro> {
    const { email, criadaEm, cadastro } = await this.buscar(id)
    const dados = cadastro.dados
    return {
      id,
      tipo: cadastro.tipo,
      frente: cadastro.frente,
      responsavelTecnico: cadastro.responsavelTecnico,
      registroNoConselho: cadastro.registroNoConselho,
      razaoSocial: dados.razaoSocial,
      cnpj: dados.cnpj,
      enviadoEm: criadaEm.toISOString(),
      consulta: dados.consulta,
      endereco: dados.endereco,
      cep: dados.cep,
      responsavel: dados.responsavel,
      email,
      situacaoCadastral: dados.situacaoCadastral,
      codigoNaturezaJuridica: dados.codigoNaturezaJuridica,
      consultadoEm: dados.consultadoEm?.toISOString() ?? null,
      proximaTentativa: dados.proximaTentativa?.toISOString() ?? null,
    }
  }

  async aprovar(id: string, admin: Sessao): Promise<void> {
    const conta = await this.buscarPendente(id)
    if (conta.cadastro.dados.consulta === 'pendente') {
      throw paraQuemUsa(
        new ConflictException('A consulta do CNPJ ainda não foi feita. Aprove depois dela.'),
      )
    }

    // A condição na gravação decide entre dois admins ao mesmo tempo (SPEC-003, CA-16; SPEC-005,
    // CA-12)
    await this.gravar(
      {
        id,
        situacao: 'pendente',
        OR: [
          { doador: { is: { consulta: 'feita' } } },
          { instituicao: { is: { consulta: 'feita' } } },
        ],
      },
      { situacao: 'aprovada', decididaPor: admin.contaId, decididaEm: new Date() },
    )
    contar('cadastros_decididos', { resultado: 'aprovado' })
    this.registro.registrar({ acao: 'cadastro.aprovado', contaId: admin.contaId, perfil: 'admin' })

    // || e não ??: WEB_URL vazio no ambiente também usa o padrão, como no AuthService
    const web = this.config.get<string>('WEB_URL') || 'http://localhost:5173'
    await this.enviar(id, 'email.aprovacao.falhou', {
      para: conta.email,
      assunto: 'Seu cadastro no Elos foi aprovado',
      texto: `Seu cadastro foi aprovado. Entre com o seu e-mail de acesso em ${web}/entrar.`,
    })
  }

  async recusar(id: string, motivo: string, admin: Sessao): Promise<void> {
    const conta = await this.buscarPendente(id)

    await this.gravar(
      { id, situacao: 'pendente' },
      {
        situacao: 'recusada',
        motivoDaRecusa: motivo,
        decididaPor: admin.contaId,
        decididaEm: new Date(),
      },
    )
    // O motivo é texto livre e pode citar alguém: fica no banco e no e-mail, nunca no log (CA-14)
    contar('cadastros_decididos', { resultado: 'recusado' })
    this.registro.registrar({ acao: 'cadastro.recusado', contaId: admin.contaId, perfil: 'admin' })

    await this.enviar(id, 'email.recusa.falhou', {
      para: conta.email,
      assunto: 'Seu cadastro no Elos não foi aprovado',
      texto: `Seu cadastro não foi aprovado. Motivo: ${motivo}`,
    })
  }

  private async buscar(id: string) {
    const conta = FORMATO_DE_UUID.test(id)
      ? await this.prisma.conta.findFirst({
          where: { id, ...NA_FILA },
          select: {
            id: true,
            email: true,
            situacao: true,
            criadaEm: true,
            doador: { select: DADOS_DO_CADASTRO },
            instituicao: { select: DADOS_DA_INSTITUICAO },
          },
        })
      : null
    const cadastro = conta && cadastroDa(conta)
    if (!conta || !cadastro) throw paraQuemUsa(new NotFoundException('Cadastro não encontrado.'))
    return { email: conta.email, situacao: conta.situacao, criadaEm: conta.criadaEm, cadastro }
  }

  private async buscarPendente(id: string) {
    const conta = await this.buscar(id)
    if (conta.situacao !== 'pendente')
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_CADASTRO_JA_ANALISADO))
    return conta
  }

  private async gravar(
    where: Parameters<PrismaService['conta']['updateMany']>[0]['where'],
    data: Parameters<PrismaService['conta']['updateMany']>[0]['data'],
  ): Promise<void> {
    const { count } = await this.prisma.conta.updateMany({ where, data })
    if (count === 0) throw paraQuemUsa(new ConflictException(MENSAGEM_DE_CADASTRO_JA_ANALISADO))
  }

  // Falha no envio não desfaz a decisão (ADR-015); o log leva só o id opaco da conta (ADR-014)
  private async enviar(contaId: string, acaoDaFalha: string, mensagem: MensagemDeEmail) {
    try {
      await this.email.enviar(mensagem)
    } catch {
      this.logger.error({ acao: acaoDaFalha, contaId }, acaoDaFalha)
    }
  }
}
