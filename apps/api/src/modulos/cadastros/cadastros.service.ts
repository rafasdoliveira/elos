import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DE_CADASTRO_JA_ANALISADO,
  type CadastroNaFila,
  type DetalheDoCadastro,
} from '@elos/contratos'
import { PinoLogger } from 'nestjs-pino'

import { EnvioDeEmail, type MensagemDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

// Um id fora do formato faria o PostgreSQL recusar a consulta com erro 500
const FORMATO_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Só contas de doador com o e-mail confirmado: admin e instituição não entram nesta spec, e um
// cadastro aprovado sem o e-mail confirmado nunca receberia o aviso (CA-2). O que fica fora da
// fila também não abre nem é decidido pelo id
const DE_DOADOR = {
  perfil: 'empresa',
  doador: { isNot: null },
  emailConfirmadoEm: { not: null },
} as const

const DADOS_DO_DOADOR = {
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
    const contas = await this.prisma.conta.findMany({
      where: { ...DE_DOADOR, situacao: 'pendente' },
      orderBy: { criadaEm: 'asc' },
      select: {
        id: true,
        criadaEm: true,
        doador: { select: { razaoSocial: true, cnpj: true, consulta: true } },
      },
    })
    return contas.flatMap(({ id, criadaEm, doador }) =>
      doador
        ? [
            {
              id,
              razaoSocial: doador.razaoSocial,
              cnpj: doador.cnpj,
              enviadoEm: criadaEm.toISOString(),
              consulta: doador.consulta,
            },
          ]
        : [],
    )
  }

  async detalhe(id: string): Promise<DetalheDoCadastro> {
    const { email, criadaEm, doador } = await this.buscar(id)
    return {
      id,
      razaoSocial: doador.razaoSocial,
      cnpj: doador.cnpj,
      enviadoEm: criadaEm.toISOString(),
      consulta: doador.consulta,
      endereco: doador.endereco,
      cep: doador.cep,
      responsavel: doador.responsavel,
      email,
      situacaoCadastral: doador.situacaoCadastral,
      codigoNaturezaJuridica: doador.codigoNaturezaJuridica,
      consultadoEm: doador.consultadoEm?.toISOString() ?? null,
      proximaTentativa: doador.proximaTentativa?.toISOString() ?? null,
    }
  }

  async aprovar(id: string, admin: Sessao): Promise<void> {
    const conta = await this.buscarPendente(id)
    if (conta.doador.consulta === 'pendente') {
      throw paraQuemUsa(
        new ConflictException('A consulta do CNPJ ainda não foi feita. Aprove depois dela.'),
      )
    }

    // A condição na gravação decide entre dois admins ao mesmo tempo (CA-16)
    await this.gravar(
      { id, situacao: 'pendente', doador: { is: { consulta: 'feita' } } },
      { situacao: 'aprovada', decididaPor: admin.contaId, decididaEm: new Date() },
    )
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
          where: { id, ...DE_DOADOR },
          select: {
            id: true,
            email: true,
            situacao: true,
            criadaEm: true,
            doador: { select: DADOS_DO_DOADOR },
          },
        })
      : null
    if (!conta?.doador) throw paraQuemUsa(new NotFoundException('Cadastro não encontrado.'))
    return { ...conta, doador: conta.doador }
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
