import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  ALFABETO_DO_CODIGO,
  MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA,
  MENSAGEM_DE_PROPOSTA_RESPONDIDA,
  hojeEmFortaleza,
  mensagemDoAceite,
  type PropostaDaInstituicao,
  type PropostaNaLista,
} from '@elos/contratos'

import { randomInt } from 'node:crypto'

import { FORMATO_DE_UUID } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { contar } from '../../compartilhado/metricas/metricas.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { componentesExplicados, fraseDaProximidade } from './frases.js'
import { diasAte } from './pontuacao.js'

// 6 caracteres sorteados com gerador criptográfico: 31^6, cerca de 887 milhões (SPEC-012, CA-4)
export function sortearCodigo(): string {
  return Array.from(
    { length: 6 },
    () => ALFABETO_DO_CODIGO[randomInt(ALFABETO_DO_CODIGO.length)],
  ).join('')
}

// A proposta mudou entre a leitura e a gravação (prazo, rodada ou outra aba)
class JaRespondida extends Error {}

// A instituição vê, aceita e recusa as próprias propostas (SPEC-011). Nada do doador sai daqui:
// nem nome, CNPJ, endereço, CEP, e-mail, condições nem id (ADR-008, CA-6)
@Injectable()
export class PropostasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  async listar(sessao: Sessao): Promise<PropostaNaLista[]> {
    const propostas = await this.prisma.proposta.findMany({
      where: { necessidade: { instituicao: { contaId: sessao.contaId } } },
      orderBy: { criadaEm: 'desc' },
      select: {
        id: true,
        situacao: true,
        prazo: true,
        retiradaEm: true,
        oferta: { select: { produto: true, categoria: true } },
      },
    })
    return propostas.map(({ oferta, prazo, retiradaEm, ...proposta }) => ({
      ...proposta,
      produto: oferta.produto,
      categoria: oferta.categoria,
      prazo: prazo.toISOString(),
      ...(retiradaEm && { retiradaEm: retiradaEm.toISOString() }),
    }))
  }

  async buscar(id: string, sessao: Sessao, agora = new Date()): Promise<PropostaDaInstituicao> {
    const proposta = await this.prisma.proposta.findFirst({
      where: { ...this.daSessao(id, sessao) },
      select: {
        id: true,
        situacao: true,
        prazo: true,
        pontuacao: true,
        prioridade: true,
        urgencia: true,
        proximidade: true,
        equidade: true,
        diasSemDoacao: true,
        aceitasEm30Dias: true,
        codigoDeRetirada: true,
        retiradaEm: true,
        oferta: {
          select: {
            produto: true,
            categoria: true,
            validade: true,
            _count: { select: { itens: true } },
            // Só o endereço, e só entre o aceite e a retirada (ADR-018, SPEC-012 CA-2 e CA-3)
            doador: { select: { endereco: true } },
          },
        },
        necessidade: {
          select: {
            descricao: true,
            quantidade: true,
            atendido: true,
            unidade: true,
            prioridade: true,
          },
        },
      },
    })
    if (!proposta) throw this.naoEncontrada()

    const { oferta, necessidade } = proposta
    const validade = oferta.validade.toISOString().slice(0, 10)
    return {
      id: proposta.id,
      produto: oferta.produto,
      categoria: oferta.categoria,
      situacao: proposta.situacao,
      prazo: proposta.prazo.toISOString(),
      itens: oferta._count.itens,
      validade,
      distancia: fraseDaProximidade(proposta.proximidade),
      necessidade: {
        descricao: necessidade.descricao,
        falta: Math.max(0, necessidade.quantidade - necessidade.atendido),
        unidade: necessidade.unidade,
      },
      pontuacao: proposta.pontuacao,
      componentes: componentesExplicados({
        prioridadeDaNecessidade: necessidade.prioridade,
        notas: {
          prioridade: proposta.prioridade,
          urgencia: proposta.urgencia,
          proximidade: proposta.proximidade,
          equidade: proposta.equidade,
        },
        diasAteAValidade: diasAte(hojeEmFortaleza(agora), validade),
        diasSemDoacao: proposta.diasSemDoacao,
        aceitasEm30Dias: proposta.aceitasEm30Dias,
      }),
      ...this.retirada(
        proposta.situacao,
        proposta.codigoDeRetirada,
        proposta.retiradaEm,
        oferta.doador.endereco,
      ),
    }
  }

  // Aceita e não retirada: endereço e código; retirada: só a data (SPEC-012, CA-1 a CA-3 e CA-10)
  private retirada(
    situacao: string,
    codigo: string | null,
    retiradaEm: Date | null,
    endereco: string,
  ): Pick<PropostaDaInstituicao, 'enderecoDeRetirada' | 'codigoDeRetirada' | 'retiradaEm'> {
    if (situacao !== 'aceita') return {}
    if (retiradaEm) return { retiradaEm: retiradaEm.toISOString() }
    if (!codigo) return {}
    return { enderecoDeRetirada: endereco, codigoDeRetirada: codigo }
  }

  // A proposta, a necessidade e a oferta mudam juntas, e só se a proposta ainda aguarda resposta
  // dentro do prazo (CA-7, CA-8, CA-14, CA-15)
  async aceitar(id: string, atendido: unknown, sessao: Sessao, agora = new Date()): Promise<void> {
    const proposta = await this.prisma.proposta.findFirst({
      where: this.daSessao(id, sessao),
      select: {
        situacao: true,
        prazo: true,
        ofertaId: true,
        necessidade: { select: { id: true, quantidade: true, atendido: true } },
      },
    })
    if (!proposta) throw this.naoEncontrada()
    if (proposta.situacao !== 'pendente' || proposta.prazo <= agora) throw this.respondida()

    const { necessidade } = proposta
    const falta = necessidade.quantidade - necessidade.atendido
    if (
      typeof atendido !== 'number' ||
      !Number.isInteger(atendido) ||
      atendido < 1 ||
      atendido > falta
    ) {
      throw paraQuemUsa(new BadRequestException(mensagemDoAceite(falta)))
    }
    const total = necessidade.atendido + atendido

    await this.responder(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: { id, situacao: 'pendente', prazo: { gt: agora } },
        data: { situacao: 'aceita', respondidaEm: agora, codigoDeRetirada: sortearCodigo() },
      })
      if (count === 0) throw new JaRespondida()
      await tx.necessidade.updateMany({
        where: { id: necessidade.id, situacao: 'em_andamento' },
        // Atendida por inteiro sai da disputa; com parte, volta a concorrer pelo que falta (CA-8)
        data: {
          atendido: total,
          situacao: total >= necessidade.quantidade ? 'atendida' : 'aberta',
        },
      })
      await tx.oferta.updateMany({
        where: { id: proposta.ofertaId, situacao: 'em_proposta' },
        data: { situacao: 'conectada' },
      })
    })
    contar('propostas_respondidas', { situacao: 'aceita' })
    this.registro.registrar({
      acao: 'proposta.aceita',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  // A oferta volta a concorrer; quem recusou não a recebe de novo, como no prazo vencido (CA-12)
  async recusar(id: string, sessao: Sessao, agora = new Date()): Promise<void> {
    const proposta = await this.prisma.proposta.findFirst({
      where: this.daSessao(id, sessao),
      select: { situacao: true, prazo: true, ofertaId: true, necessidadeId: true },
    })
    if (!proposta) throw this.naoEncontrada()
    if (proposta.situacao !== 'pendente' || proposta.prazo <= agora) throw this.respondida()

    await this.responder(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: { id, situacao: 'pendente', prazo: { gt: agora } },
        data: { situacao: 'recusada', respondidaEm: agora },
      })
      if (count === 0) throw new JaRespondida()
      await tx.necessidade.updateMany({
        where: { id: proposta.necessidadeId, situacao: 'em_andamento' },
        data: { situacao: 'aberta' },
      })
      await tx.oferta.updateMany({
        where: { id: proposta.ofertaId, situacao: 'em_proposta' },
        data: { situacao: 'disponivel' },
      })
    })
    contar('propostas_respondidas', { situacao: 'recusada' })
    this.registro.registrar({
      acao: 'proposta.recusada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  private async responder(gravar: (tx: Prisma.TransactionClient) => Promise<void>): Promise<void> {
    try {
      await this.prisma.$transaction(gravar)
    } catch (erro) {
      if (erro instanceof JaRespondida) throw this.respondida()
      throw erro
    }
  }

  // A de outra instituição responde igual à que não existe (CA-16)
  private daSessao(id: string, sessao: Sessao) {
    if (!FORMATO_DE_UUID.test(id)) throw this.naoEncontrada()
    return { id, necessidade: { instituicao: { contaId: sessao.contaId } } }
  }

  private naoEncontrada() {
    return paraQuemUsa(new NotFoundException(MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA))
  }

  private respondida() {
    return paraQuemUsa(new ConflictException(MENSAGEM_DE_PROPOSTA_RESPONDIDA))
  }
}
