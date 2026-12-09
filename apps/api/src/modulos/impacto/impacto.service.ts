import { Injectable } from '@nestjs/common'
import {
  hojeEmFortaleza,
  type ImpactoDaInstituicao,
  type ImpactoDaPlataforma,
  type ImpactoDoDoador,
  type ImpactoProprio,
} from '@elos/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { periodoDaPlataforma, periodoProprio, type DoacaoConcluida } from './calculo.js'

const UMA_HORA = 60 * 60 * 1000

function mesEmFortaleza(data: Date): string {
  return hojeEmFortaleza(data).slice(0, 7)
}

// Só as ofertas concluídas, pela data da retirada confirmada (SPEC-014, CA-7 e CA-8)
@Injectable()
export class ImpactoService {
  private calculado?: ImpactoDaPlataforma

  constructor(private readonly prisma: PrismaService) {}

  // No máximo um cálculo por hora; no meio dela, o anterior (ADR-028, CA-11)
  async daPlataforma(agora = new Date()): Promise<ImpactoDaPlataforma> {
    if (
      this.calculado &&
      agora.getTime() - new Date(this.calculado.atualizadoEm).getTime() < UMA_HORA
    ) {
      return this.calculado
    }
    const doacoes = await this.concluidas({})
    const mes = mesEmFortaleza(agora)
    this.calculado = {
      mes: periodoDaPlataforma(doacoes.filter((d) => d.mes === mes)),
      total: periodoDaPlataforma(doacoes),
      atualizadoEm: agora.toISOString(),
    }
    return this.calculado
  }

  // Calculado a cada chamada, só com as ofertas do próprio doador (SPEC-015, CA-5)
  async doDoador(sessao: Sessao, agora = new Date()): Promise<ImpactoDoDoador> {
    return this.proprio(await this.concluidas({ doador: { contaId: sessao.contaId } }), agora)
  }

  // Calculado a cada chamada, só com o que foi retirado por uma necessidade da própria
  // instituição: a proposta recusada ou expirada não tem retirada (SPEC-016, CA-5)
  async daInstituicao(sessao: Sessao, agora = new Date()): Promise<ImpactoDaInstituicao> {
    const filtro: Prisma.OfertaWhereInput = {
      propostas: {
        some: {
          OR: [{ retiradaEm: { not: null } }, { entregueEm: { not: null } }],
          necessidade: { instituicao: { contaId: sessao.contaId } },
        },
      },
    }
    return this.proprio(await this.concluidas(filtro), agora)
  }

  private proprio(doacoes: DoacaoConcluida[], agora: Date): ImpactoProprio {
    const mes = mesEmFortaleza(agora)
    return {
      mes: periodoProprio(doacoes.filter((d) => d.mes === mes)),
      total: periodoProprio(doacoes),
    }
  }

  private async concluidas(filtro: Prisma.OfertaWhereInput): Promise<DoacaoConcluida[]> {
    const ofertas = await this.prisma.oferta.findMany({
      where: { ...filtro, situacao: 'concluida' },
      select: {
        doadorId: true,
        categoria: true,
        itens: { select: { quantidade: true, pesoDaUnidade: true } },
        propostas: {
          // A doação chega pela retirada (SPEC-012) ou pela entrega (SPEC-019, CA-14)
          where: { OR: [{ retiradaEm: { not: null } }, { entregueEm: { not: null } }] },
          select: {
            retiradaEm: true,
            entregueEm: true,
            necessidade: { select: { instituicaoId: true } },
          },
        },
      },
    })
    return ofertas.flatMap(({ doadorId, categoria, itens, propostas }) => {
      const [proposta] = propostas
      const chegouEm = proposta?.retiradaEm ?? proposta?.entregueEm
      if (!proposta || !chegouEm) return []
      return [
        {
          doadorId,
          instituicaoId: proposta.necessidade.instituicaoId,
          categoria,
          kg: itens.reduce((soma, item) => soma + item.quantidade * item.pesoDaUnidade, 0),
          mes: mesEmFortaleza(chegouEm),
        },
      ]
    })
  }
}
