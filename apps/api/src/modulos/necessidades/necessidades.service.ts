import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  MENSAGEM_DE_CATEGORIA_FECHADA,
  MENSAGEM_DE_CATEGORIA_FORA_DA_FRENTE,
  MENSAGEM_DE_DATA_LIMITE_PASSADA,
  MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL,
  MENSAGEM_DE_NECESSIDADE_NAO_ENCONTRADA,
  categoriaAceitaPelaFrente,
  dataLimitePassou,
  hojeEmFortaleza,
  mensagemDeQuantidadeAbaixoDoAtendido,
  type NecessidadeDaInstituicao,
  type FrenteDaInstituicao,
  type FrenteDeAtuacao,
  type NovaNecessidade,
  type SituacaoDaNecessidade,
} from '@elos/contratos'

import { FORMATO_DE_UUID, inicioDoDia } from '../../compartilhado/formatos.js'
import { FRENTE_DO_CONTRATO } from '../../compartilhado/frentes.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { contar } from '../../compartilhado/metricas/metricas.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

// Os enums do banco não aceitam hífen
const SITUACAO_NO_BANCO = {
  aberta: 'aberta',
  'em-andamento': 'em_andamento',
  atendida: 'atendida',
  encerrada: 'encerrada',
} as const satisfies Record<SituacaoDaNecessidade, string>

const SITUACAO_DO_CONTRATO = {
  aberta: 'aberta',
  em_andamento: 'em-andamento',
  atendida: 'atendida',
  encerrada: 'encerrada',
} as const

const MOTIVO_DO_CONTRATO = { instituicao: 'instituicao', data_limite: 'data-limite' } as const

const CAMPOS = {
  id: true,
  descricao: true,
  categoria: true,
  quantidade: true,
  atendido: true,
  unidade: true,
  prioridade: true,
  dataLimite: true,
  situacao: true,
  criadaEm: true,
  encerradaEm: true,
  motivoDoEncerramento: true,
} as const

type Gravada = {
  id: string
  descricao: string
  categoria: NecessidadeDaInstituicao['categoria']
  quantidade: number
  atendido: number
  unidade: NecessidadeDaInstituicao['unidade']
  prioridade: NecessidadeDaInstituicao['prioridade']
  dataLimite: Date | null
  situacao: keyof typeof SITUACAO_DO_CONTRATO
  criadaEm: Date
  encerradaEm: Date | null
  motivoDoEncerramento: keyof typeof MOTIVO_DO_CONTRATO | null
}

function paraOContrato(necessidade: Gravada): NecessidadeDaInstituicao {
  return {
    ...necessidade,
    dataLimite: necessidade.dataLimite?.toISOString().slice(0, 10) ?? null,
    situacao: SITUACAO_DO_CONTRATO[necessidade.situacao],
    criadaEm: necessidade.criadaEm.toISOString(),
    encerradaEm: necessidade.encerradaEm?.toISOString() ?? null,
    motivoDoEncerramento: necessidade.motivoDoEncerramento
      ? MOTIVO_DO_CONTRATO[necessidade.motivoDoEncerramento]
      : null,
  }
}

function naoEncontrada() {
  return paraQuemUsa(new NotFoundException(MENSAGEM_DE_NECESSIDADE_NAO_ENCONTRADA))
}

@Injectable()
export class NecessidadesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  async registrar(dados: NovaNecessidade, sessao: Sessao): Promise<NecessidadeDaInstituicao> {
    const instituicao = await this.instituicaoDa(sessao)
    this.conferir(dados, instituicao.frente)
    const criada = await this.prisma.necessidade.create({
      data: { instituicaoId: instituicao.id, ...this.campos(dados) },
      select: CAMPOS,
    })
    contar('necessidades_criadas', { categoria: dados.categoria, frente: instituicao.frente })
    this.registrarAcao('necessidade.registrada', sessao)
    return paraOContrato(criada)
  }

  async frente(sessao: Sessao): Promise<FrenteDaInstituicao> {
    const { frente } = await this.instituicaoDa(sessao)
    return { frente }
  }

  // Só as da instituição da sessão (CA-19), as mais novas primeiro (CA-11)
  async listar(
    situacao: SituacaoDaNecessidade,
    sessao: Sessao,
  ): Promise<NecessidadeDaInstituicao[]> {
    const necessidades = await this.prisma.necessidade.findMany({
      where: { instituicao: { contaId: sessao.contaId }, situacao: SITUACAO_NO_BANCO[situacao] },
      orderBy: { criadaEm: 'desc' },
      select: CAMPOS,
    })
    return necessidades.map(paraOContrato)
  }

  async buscar(id: string, sessao: Sessao): Promise<NecessidadeDaInstituicao> {
    return paraOContrato(await this.daSessao(id, sessao))
  }

  async editar(
    id: string,
    dados: NovaNecessidade,
    sessao: Sessao,
  ): Promise<NecessidadeDaInstituicao> {
    const atual = await this.daSessao(id, sessao)
    if (atual.situacao !== 'aberta') {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL))
    }
    const instituicao = await this.instituicaoDa(sessao)
    this.conferir(dados, instituicao.frente)
    if (dados.quantidade < atual.atendido) {
      throw paraQuemUsa(
        new BadRequestException(
          mensagemDeQuantidadeAbaixoDoAtendido(atual.atendido, atual.unidade),
        ),
      )
    }

    // Condicional: uma conexão ou um encerramento ao mesmo tempo não é sobrescrito
    const { count } = await this.prisma.necessidade.updateMany({
      where: { id, situacao: 'aberta', atendido: { lte: dados.quantidade } },
      data: this.campos(dados),
    })
    if (count === 0) {
      // Mudou entre a leitura e a gravação: a resposta diz o que mudou
      const agora = await this.daSessao(id, sessao)
      if (agora.situacao === 'aberta') {
        throw paraQuemUsa(
          new BadRequestException(
            mensagemDeQuantidadeAbaixoDoAtendido(agora.atendido, agora.unidade),
          ),
        )
      }
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL))
    }
    this.registrarAcao('necessidade.editada', sessao)
    return this.buscar(id, sessao)
  }

  async encerrar(id: string, sessao: Sessao): Promise<void> {
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada()
    const daSessao = { id, instituicao: { contaId: sessao.contaId } }
    const { count } = await this.prisma.necessidade.updateMany({
      where: { ...daSessao, situacao: 'aberta' },
      data: { situacao: 'encerrada', encerradaEm: new Date(), motivoDoEncerramento: 'instituicao' },
    })
    if (count === 0) {
      // A de outra instituição responde igual à que não existe (CA-19)
      const existe = await this.prisma.necessidade.findFirst({
        where: daSessao,
        select: { id: true },
      })
      if (!existe) throw naoEncontrada()
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL))
    }
    this.registrarAcao('necessidade.encerrada', sessao)
  }

  // A data-limite de hoje ainda vale; a em andamento segue até o fim da proposta (CA-9 e CA-10)
  async encerrarVencidas(agora: Date): Promise<void> {
    const { count } = await this.prisma.necessidade.updateMany({
      where: { situacao: 'aberta', dataLimite: { lt: inicioDoDia(hojeEmFortaleza(agora)) } },
      data: { situacao: 'encerrada', encerradaEm: agora, motivoDoEncerramento: 'data_limite' },
    })
    // Sem conta: quem encerra é o relógio. Nem o texto nem a instituição vão ao log (ADR-014)
    if (count > 0) this.registro.registrarSemConta('necessidade.encerrada')
  }

  private async instituicaoDa(sessao: Sessao) {
    const instituicao = await this.prisma.instituicao.findUnique({
      where: { contaId: sessao.contaId },
      select: { id: true, frente: true },
    })
    if (!instituicao) throw new ForbiddenException()
    return { id: instituicao.id, frente: FRENTE_DO_CONTRATO[instituicao.frente] }
  }

  // Conferidas aqui, e não no schema, para a mensagem chegar à tela (CA-3, CA-4 e CA-8)
  private conferir(dados: NovaNecessidade, frente: FrenteDeAtuacao) {
    if (dados.categoria === 'medicamentos') {
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CATEGORIA_FECHADA))
    }
    if (!categoriaAceitaPelaFrente(dados.categoria, frente)) {
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CATEGORIA_FORA_DA_FRENTE))
    }
    if (dados.dataLimite && dataLimitePassou(dados.dataLimite, new Date())) {
      throw paraQuemUsa(new BadRequestException(MENSAGEM_DE_DATA_LIMITE_PASSADA))
    }
  }

  private campos(dados: NovaNecessidade) {
    return {
      descricao: dados.descricao,
      // Conferida antes: medicamentos não chega aqui (CA-4)
      categoria: dados.categoria as Exclude<NovaNecessidade['categoria'], 'medicamentos'>,
      quantidade: dados.quantidade,
      unidade: dados.unidade,
      prioridade: dados.prioridade,
      dataLimite: dados.dataLimite ? inicioDoDia(dados.dataLimite) : null,
    }
  }

  private async daSessao(id: string, sessao: Sessao): Promise<Gravada> {
    const necessidade = FORMATO_DE_UUID.test(id)
      ? await this.prisma.necessidade.findFirst({
          where: { id, instituicao: { contaId: sessao.contaId } },
          select: CAMPOS,
        })
      : null
    if (!necessidade) throw naoEncontrada()
    return necessidade
  }

  private registrarAcao(acao: string, sessao: Sessao) {
    // Sem o texto de "O que precisamos" (CA-21)
    this.registro.registrar({ acao, contaId: sessao.contaId, perfil: sessao.perfil })
  }
}
