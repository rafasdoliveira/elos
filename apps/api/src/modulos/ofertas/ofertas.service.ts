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
  MENSAGEM_DE_OFERTA_NAO_CANCELAVEL,
  MENSAGEM_DE_OFERTA_NAO_ENCONTRADA,
  MENSAGEM_DE_VALIDADE_VENCIDA,
  hojeEmFortaleza,
  modoDaEntrega,
  validadeJaPassou,
  type NovaOferta,
  type OfertaDoDoador,
  type RespostaDaOferta,
} from '@elos/contratos'

import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

// Um id fora do formato faria o PostgreSQL recusar a consulta com erro 500
const FORMATO_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A validade é gravada como a meia-noite UTC do dia (SPEC-007)
function inicioDoDia(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`)
}

@Injectable()
export class OfertasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  async publicar(oferta: NovaOferta, sessao: Sessao): Promise<RespostaDaOferta> {
    if (oferta.categoria === 'medicamentos') {
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CATEGORIA_FECHADA))
    }
    // Conferida aqui, e não no schema, para a mensagem chegar à tela (CA-10)
    if (validadeJaPassou(oferta.validade, new Date())) {
      throw paraQuemUsa(new BadRequestException(MENSAGEM_DE_VALIDADE_VENCIDA))
    }
    const doador = await this.prisma.doador.findUnique({
      where: { contaId: sessao.contaId },
      select: { id: true },
    })
    if (!doador) throw new ForbiddenException()

    const criada = await this.prisma.oferta.create({
      data: {
        doadorId: doador.id,
        produto: oferta.produto,
        categoria: oferta.categoria,
        validade: inicioDoDia(oferta.validade),
        condicoes: oferta.condicoes || null,
        // Calculado aqui: o modo enviado pela tela não vale (CA-8)
        modo: modoDaEntrega(oferta.itens),
        itens: { create: oferta.itens },
      },
      select: { id: true, modo: true },
    })
    this.registro.registrar({
      acao: 'oferta.publicada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
    return criada
  }

  // Só as do doador da sessão (CA-4), sem as condições nem dados do doador (CA-5)
  async listar(sessao: Sessao): Promise<OfertaDoDoador[]> {
    const ofertas = await this.prisma.oferta.findMany({
      where: { doador: { contaId: sessao.contaId } },
      orderBy: { criadaEm: 'desc' },
      select: {
        id: true,
        produto: true,
        categoria: true,
        validade: true,
        modo: true,
        situacao: true,
        _count: { select: { itens: true } },
      },
    })
    return ofertas.map(({ _count, validade, ...oferta }) => ({
      ...oferta,
      validade: validade.toISOString().slice(0, 10),
      itens: _count.itens,
    }))
  }

  async cancelar(id: string, sessao: Sessao): Promise<void> {
    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_OFERTA_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada
    const daSessao = { id, doador: { contaId: sessao.contaId } }
    // Condicional: uma expiração ou um cancelamento ao mesmo tempo não é sobrescrito
    const { count } = await this.prisma.oferta.updateMany({
      where: { ...daSessao, situacao: 'disponivel' },
      data: { situacao: 'cancelada', canceladaEm: new Date() },
    })
    if (count === 0) {
      // A de outro doador responde igual à que não existe (CA-9)
      const existe = await this.prisma.oferta.findFirst({ where: daSessao, select: { id: true } })
      if (!existe) throw naoEncontrada
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_OFERTA_NAO_CANCELAVEL))
    }
    this.registro.registrar({
      acao: 'oferta.cancelada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  // A validade de hoje ainda vale: expira a partir do dia seguinte em Fortaleza (CA-11)
  async expirarVencidas(agora: Date): Promise<void> {
    const { count } = await this.prisma.oferta.updateMany({
      where: { situacao: 'disponivel', validade: { lt: inicioDoDia(hojeEmFortaleza(agora)) } },
      data: { situacao: 'expirada', expiradaEm: agora },
    })
    // Sem conta: quem expira é o relógio. Nem produto nem doador vão ao log (ADR-014)
    if (count > 0) this.registro.registrarSemConta('oferta.expirada')
  }
}
