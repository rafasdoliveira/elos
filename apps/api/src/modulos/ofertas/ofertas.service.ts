import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  MENSAGEM_DE_CATEGORIA_FECHADA,
  MENSAGEM_DE_VALIDADE_VENCIDA,
  modoDaEntrega,
  validadeJaPassou,
  type NovaOferta,
  type RespostaDaOferta,
} from '@elos/contratos'

import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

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
        validade: new Date(`${oferta.validade}T00:00:00Z`),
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
}
