import { Injectable, NotFoundException } from '@nestjs/common'
import {
  MENSAGEM_DE_CONEXAO_NAO_ENCONTRADA,
  ROTULOS_DAS_SITUACOES_DO_PEDIDO,
  type ConexaoNaAuditoria,
  type DetalheDaAuditoria,
  type FiltroDeConexoesDaAuditoria,
  type FiltroDeNecessidadesDaAuditoria,
  type FiltroDeOfertasDaAuditoria,
  type NecessidadeNaAuditoria,
  type OfertaNaAuditoria,
  type SituacaoDaNecessidade,
  type SituacaoDaOferta,
  type SituacaoDoPedidoDeEntrega,
  pesosDaPontuacao,
  situacaoDoPedidoDeEntrega,
} from '@elos/contratos'

import { FORMATO_DE_UUID } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { Prisma } from '../../generated/prisma/client.js'
import { componentesExplicados } from '../conexoes/frases.js'

const DA_OFERTA = {
  id: true,
  produto: true,
  categoria: true,
  situacao: true,
  validade: true,
  criadaEm: true,
  doador: { select: { razaoSocial: true, cnpj: true } },
} as const

const DA_NECESSIDADE = {
  id: true,
  descricao: true,
  categoria: true,
  prioridade: true,
  quantidade: true,
  atendido: true,
  unidade: true,
  situacao: true,
  criadaEm: true,
  instituicao: { select: { razaoSocial: true, cnpj: true } },
} as const

const DA_CONEXAO = {
  id: true,
  situacao: true,
  prazo: true,
  criadaEm: true,
  chegada: true,
  situacaoDaEntrega: true,
  retiradaEm: true,
  entregueEm: true,
  oferta: {
    select: { produto: true, doador: { select: { razaoSocial: true, cnpj: true } } },
  },
  necessidade: {
    select: { descricao: true, instituicao: { select: { razaoSocial: true, cnpj: true } } },
  },
} as const

const DO_DETALHE = {
  ...DA_CONEXAO,
  pontuacao: true,
  prioridade: true,
  urgencia: true,
  proximidade: true,
  equidade: true,
  pesos: true,
  diasSemDoacao: true,
  aceitasEm30Dias: true,
  respondidaEm: true,
  expiradaEm: true,
  devolvidaEm: true,
  motivoDaDevolucao: true,
  oferta: {
    select: {
      id: true,
      produto: true,
      categoria: true,
      validade: true,
      doador: { select: { razaoSocial: true, cnpj: true } },
    },
  },
  necessidade: {
    select: {
      id: true,
      descricao: true,
      categoria: true,
      prioridade: true,
      quantidade: true,
      atendido: true,
      unidade: true,
      instituicao: { select: { razaoSocial: true, cnpj: true } },
    },
  },
  situacoesDaEntrega: {
    select: { situacao: true, em: true },
    orderBy: { em: 'asc' },
  },
  valoresConfirmados: {
    select: { valorEmCentavos: true, confirmadoEm: true },
    orderBy: { confirmadoEm: 'asc' },
  },
  mensagens: {
    select: {
      id: true,
      autor: true,
      texto: true,
      enviadaEm: true,
      denuncia: { select: { resultado: true } },
    },
    orderBy: { enviadaEm: 'asc' },
  },
} as const

const MOTIVO_DA_DEVOLUCAO: Record<string, string> = {
  prazo: 'a entrega não saiu a tempo',
  validade: 'a validade venceu',
  desistencia: 'a instituição desistiu',
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

// A busca do admin ignora maiúsculas, acentos e a máscara do CNPJ (SPEC-032, CA-4/CA-8/CA-11)
function contem(busca: string | undefined, ...textos: (string | null | undefined)[]): boolean {
  if (!busca) return true
  const termo = normalizar(busca.trim())
  const digitos = busca.replace(/\D/g, '')
  return textos.some((texto) => {
    if (!texto) return false
    return (
      normalizar(texto).includes(termo) ||
      (digitos !== '' && texto.replace(/\D/g, '').includes(digitos))
    )
  })
}

function situacaoDaOferta(
  situacao: 'disponivel' | 'em_proposta' | 'conectada' | 'concluida' | 'expirada' | 'cancelada',
): SituacaoDaOferta {
  return situacao === 'em_proposta' ? 'em-proposta' : situacao
}

function situacaoDaNecessidade(
  situacao: 'aberta' | 'em_andamento' | 'atendida' | 'encerrada',
): SituacaoDaNecessidade {
  return situacao === 'em_andamento' ? 'em-andamento' : situacao
}

function emReais(centavos: number): string {
  return `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`
}

@Injectable()
export class AdministracaoService {
  constructor(private readonly prisma: PrismaService) {}

  async listarOfertas(filtros: FiltroDeOfertasDaAuditoria): Promise<OfertaNaAuditoria[]> {
    if (filtros.categoria === 'medicamentos') return []
    const where: Prisma.OfertaWhereInput = {
      ...(filtros.situacao && {
        situacao: filtros.situacao === 'em-proposta' ? 'em_proposta' : filtros.situacao,
      }),
      ...(filtros.categoria && {
        categoria: filtros.categoria as 'alimentos' | 'higiene' | 'limpeza' | 'outros',
      }),
    }
    const ofertas = await this.prisma.oferta.findMany({
      where,
      orderBy: { criadaEm: 'desc' },
      select: DA_OFERTA,
    })
    return ofertas
      .filter((oferta) => contem(filtros.busca, oferta.doador.razaoSocial, oferta.doador.cnpj))
      .map((oferta) => ({
        id: oferta.id,
        doador: oferta.doador,
        produto: oferta.produto,
        categoria: oferta.categoria,
        situacao: situacaoDaOferta(oferta.situacao),
        validade: oferta.validade.toISOString().slice(0, 10),
        criadaEm: oferta.criadaEm.toISOString(),
      }))
  }

  async listarNecessidades(
    filtros: FiltroDeNecessidadesDaAuditoria,
  ): Promise<NecessidadeNaAuditoria[]> {
    if (filtros.categoria === 'medicamentos') return []
    const where: Prisma.NecessidadeWhereInput = {
      ...(filtros.situacao && {
        situacao: filtros.situacao === 'em-andamento' ? 'em_andamento' : filtros.situacao,
      }),
      ...(filtros.categoria && {
        categoria: filtros.categoria as 'alimentos' | 'higiene' | 'limpeza' | 'outros',
      }),
    }
    const necessidades = await this.prisma.necessidade.findMany({
      where,
      orderBy: { criadaEm: 'desc' },
      select: DA_NECESSIDADE,
    })
    return necessidades
      .filter((necessidade) =>
        contem(filtros.busca, necessidade.instituicao.razaoSocial, necessidade.instituicao.cnpj),
      )
      .map((necessidade) => ({
        id: necessidade.id,
        instituicao: necessidade.instituicao,
        descricao: necessidade.descricao,
        categoria: necessidade.categoria,
        prioridade: necessidade.prioridade,
        quantidade: necessidade.quantidade,
        atendido: necessidade.atendido,
        unidade: necessidade.unidade,
        situacao: situacaoDaNecessidade(necessidade.situacao),
        criadaEm: necessidade.criadaEm.toISOString(),
      }))
  }

  async listarConexoes(filtros: FiltroDeConexoesDaAuditoria): Promise<ConexaoNaAuditoria[]> {
    const propostas = await this.prisma.proposta.findMany({
      where: { ...(filtros.situacao && { situacao: filtros.situacao }) },
      orderBy: { criadaEm: 'desc' },
      select: DA_CONEXAO,
    })
    return propostas
      .filter((proposta) =>
        contem(
          filtros.busca,
          proposta.oferta.doador.razaoSocial,
          proposta.oferta.doador.cnpj,
          proposta.necessidade.instituicao.razaoSocial,
          proposta.necessidade.instituicao.cnpj,
        ),
      )
      .map((proposta) => this.naLista(proposta))
  }

  async detalhe(id: string): Promise<DetalheDaAuditoria> {
    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_CONEXAO_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada
    const proposta = await this.prisma.proposta.findFirst({ where: { id }, select: DO_DETALHE })
    if (!proposta) throw naoEncontrada

    const anteriores = await this.prisma.proposta.findMany({
      where: {
        ofertaId: proposta.oferta.id,
        criadaEm: { lt: proposta.criadaEm },
        situacao: { in: ['recusada', 'expirada'] },
      },
      orderBy: { criadaEm: 'asc' },
      select: {
        situacao: true,
        respondidaEm: true,
        expiradaEm: true,
        criadaEm: true,
        necessidade: { select: { instituicao: { select: { razaoSocial: true } } } },
      },
    })

    const prioridade =
      proposta.prioridade === 100 ? 'alta' : proposta.prioridade === 60 ? 'media' : 'baixa'
    const validade = proposta.oferta.validade.toISOString().slice(0, 10)
    const criadaEm = proposta.criadaEm.toISOString().slice(0, 10)
    const diasAteAValidade = Math.round(
      (Date.parse(`${validade}T00:00:00Z`) - Date.parse(`${criadaEm}T00:00:00Z`)) / 86_400_000,
    )
    const componentes = componentesExplicados({
      prioridadeDaNecessidade: prioridade,
      notas: {
        prioridade: proposta.prioridade,
        urgencia: proposta.urgencia,
        proximidade: proposta.proximidade,
        equidade: proposta.equidade,
      },
      diasAteAValidade,
      diasSemDoacao: proposta.diasSemDoacao,
      aceitasEm30Dias: proposta.aceitasEm30Dias,
    })
    const pesos = pesosDaPontuacao.safeParse(proposta.pesos)

    const linhaDoTempo: { em: Date; texto: string }[] = []
    const evento = (em: Date | null | undefined, texto: string) => {
      if (em) linhaDoTempo.push({ em, texto })
    }
    evento(proposta.criadaEm, 'Proposta criada')
    evento(proposta.prazo, 'Prazo para responder')
    if (proposta.respondidaEm) {
      evento(
        proposta.respondidaEm,
        proposta.situacao === 'aceita' ? 'Proposta aceita' : 'Proposta recusada',
      )
    }
    evento(proposta.expiradaEm, 'Proposta expirou')
    if (proposta.chegada === 'retirada') {
      evento(proposta.respondidaEm, 'Retirada escolhida')
    }
    if (proposta.chegada === 'entrega') {
      evento(proposta.situacoesDaEntrega[0]?.em ?? proposta.respondidaEm, 'Entrega escolhida')
    }
    for (const situacao of proposta.situacoesDaEntrega) {
      const rotulo =
        ROTULOS_DAS_SITUACOES_DO_PEDIDO[situacao.situacao as SituacaoDoPedidoDeEntrega] ??
        situacao.situacao
      evento(situacao.em, `Entrega: ${rotulo}`)
    }
    evento(proposta.retiradaEm, 'Retirada concluída')
    if (!proposta.situacoesDaEntrega.some((situacao) => situacao.situacao === 'entregue')) {
      evento(proposta.entregueEm, 'Entrega concluída')
    }
    if (proposta.devolvidaEm) {
      const motivo = proposta.motivoDaDevolucao
        ? `: ${MOTIVO_DA_DEVOLUCAO[proposta.motivoDaDevolucao]}`
        : ''
      evento(proposta.devolvidaEm, `Doação devolvida${motivo}`)
    }
    for (const valor of proposta.valoresConfirmados) {
      evento(valor.confirmadoEm, `Valor da entrega confirmado: ${emReais(valor.valorEmCentavos)}`)
    }
    linhaDoTempo.sort((a, b) => a.em.getTime() - b.em.getTime())

    return {
      conexao: {
        ...this.naLista(proposta),
        oferta: {
          id: proposta.oferta.id,
          produto: proposta.oferta.produto,
          categoria: proposta.oferta.categoria,
          validade,
        },
        necessidade: {
          id: proposta.necessidade.id,
          descricao: proposta.necessidade.descricao,
          categoria: proposta.necessidade.categoria,
          prioridade: proposta.necessidade.prioridade,
          quantidade: proposta.necessidade.quantidade,
          atendido: proposta.necessidade.atendido,
          unidade: proposta.necessidade.unidade,
        },
        doador: proposta.oferta.doador,
        instituicao: proposta.necessidade.instituicao,
        respondidaEm: proposta.respondidaEm?.toISOString() ?? null,
        devolvidaEm: proposta.devolvidaEm?.toISOString() ?? null,
      },
      pontuacao: {
        total: proposta.pontuacao,
        componentes,
        pesos: pesos.success ? pesos.data : null,
      },
      anteriores: anteriores.map((anterior) => ({
        instituicao: anterior.necessidade.instituicao.razaoSocial,
        situacao: anterior.situacao as 'recusada' | 'expirada',
        em: (anterior.respondidaEm ?? anterior.expiradaEm ?? anterior.criadaEm).toISOString(),
      })),
      linhaDoTempo: linhaDoTempo.map((evento) => ({
        em: evento.em.toISOString(),
        texto: evento.texto,
      })),
      conversa: proposta.mensagens.map((mensagem) => ({
        id: mensagem.id,
        autor: mensagem.autor,
        texto: mensagem.texto,
        enviadaEm: mensagem.enviadaEm.toISOString(),
        removida: mensagem.denuncia?.resultado === 'procedente',
      })),
    }
  }

  private naLista(proposta: {
    id: string
    situacao: 'pendente' | 'aceita' | 'recusada' | 'expirada' | 'devolvida'
    prazo: Date
    criadaEm: Date
    chegada: 'entrega' | 'retirada' | null
    situacaoDaEntrega: string | null
    retiradaEm: Date | null
    entregueEm: Date | null
    oferta: { produto: string; doador: { razaoSocial: string; cnpj: string } }
    necessidade: { descricao: string; instituicao: { razaoSocial: string; cnpj: string } }
  }): ConexaoNaAuditoria {
    const situacaoDaEntrega = situacaoDoPedidoDeEntrega.safeParse(proposta.situacaoDaEntrega)
    return {
      id: proposta.id,
      doador: {
        razaoSocial: proposta.oferta.doador.razaoSocial,
        cnpj: proposta.oferta.doador.cnpj,
      },
      produto: proposta.oferta.produto,
      instituicao: {
        razaoSocial: proposta.necessidade.instituicao.razaoSocial,
        cnpj: proposta.necessidade.instituicao.cnpj,
      },
      necessidade: { descricao: proposta.necessidade.descricao },
      situacao: proposta.situacao,
      prazo: proposta.prazo.toISOString(),
      criadaEm: proposta.criadaEm.toISOString(),
      ...(proposta.chegada && { chegada: proposta.chegada }),
      ...(situacaoDaEntrega.success && { situacaoDaEntrega: situacaoDaEntrega.data }),
      ...(proposta.retiradaEm && { retiradaEm: proposta.retiradaEm.toISOString() }),
      ...(proposta.entregueEm && { entregueEm: proposta.entregueEm.toISOString() }),
    }
  }
}
