import { Injectable } from '@nestjs/common'
import { hojeEmFortaleza, type ImpactoDaPlataforma, type ImpactoDoDoador } from '@elos/contratos'

import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { periodoDaPlataforma, periodoDoDoador, type DoacaoConcluida } from './calculo.js'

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
    const doacoes = await this.concluidas({ doador: { contaId: sessao.contaId } })
    const mes = mesEmFortaleza(agora)
    return {
      mes: periodoDoDoador(doacoes.filter((d) => d.mes === mes)),
      total: periodoDoDoador(doacoes),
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
          where: { retiradaEm: { not: null } },
          select: { retiradaEm: true, necessidade: { select: { instituicaoId: true } } },
        },
      },
    })
    return ofertas.flatMap(({ doadorId, categoria, itens, propostas }) => {
      const [proposta] = propostas
      if (!proposta?.retiradaEm) return []
      return [
        {
          doadorId,
          instituicaoId: proposta.necessidade.instituicaoId,
          categoria,
          kg: itens.reduce((soma, item) => soma + item.quantidade * item.pesoDaUnidade, 0),
          mes: mesEmFortaleza(proposta.retiradaEm),
        },
      ]
    })
  }
}
