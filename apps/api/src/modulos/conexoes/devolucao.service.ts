import { Injectable } from '@nestjs/common'
import { hojeEmFortaleza, type MotivoDaDevolucao } from '@elos/contratos'

import { inicioDoDia } from '../../compartilhado/formatos.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { AvisosAoDoadorService } from './avisos-ao-doador.service.js'
import type { Destino } from './avisos-da-entrega.service.js'
import { SITUACOES_DE_FALHA } from './entrega.js'

// A doação cuja entrega falhou passa adiante (SPEC-026, ADR-018): a proposta, a necessidade e a
// oferta mudam juntas. A rodada da conexão propõe a oferta disponível a outra instituição
@Injectable()
export class DevolucaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly doador: AvisosAoDoadorService,
  ) {}

  // A condição vai na gravação: um pedido ou uma troca ao mesmo tempo não é desfeito. Devolve null
  // quando a proposta já não a cumpre. O doador fica sabendo que o entregador não vem (SPEC-028)
  async devolver(
    id: string,
    motivo: MotivoDaDevolucao,
    agora: Date,
    condicao: Prisma.PropostaWhereInput = {},
  ): Promise<Destino | null> {
    const devolvida = await this.gravar(id, motivo, agora, condicao)
    if (devolvida) await this.doador.coletaQueNaoVem(id, motivo)
    return devolvida
  }

  private gravar(
    id: string,
    motivo: MotivoDaDevolucao,
    agora: Date,
    condicao: Prisma.PropostaWhereInput,
  ): Promise<Destino | null> {
    const hoje = inicioDoDia(hojeEmFortaleza(agora))
    const emFalha: Prisma.PropostaWhereInput = {
      id,
      situacao: 'aceita',
      chegada: 'entrega',
      situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
    }
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: { AND: [emFalha, condicao] },
        data: {
          situacao: 'devolvida',
          motivoDaDevolucao: motivo,
          devolvidaEm: agora,
          telefoneDaEntrega: null,
          proximaTentativaEm: null,
          novaCotacaoEmCentavos: null,
          referenciaEmEnvio: null,
        },
      })
      if (count === 0) return null
      const proposta = await tx.proposta.findUniqueOrThrow({
        where: { id },
        select: {
          quantidadeAceita: true,
          ofertaId: true,
          necessidadeId: true,
          oferta: { select: { produto: true, validade: true } },
          necessidade: {
            select: {
              instituicao: { select: { contaId: true, conta: { select: { email: true } } } },
            },
          },
        },
      })
      // Sem a quantidade (aceite antigo), não há como saber o que desfazer
      if (proposta.quantidadeAceita) {
        await tx.necessidade.update({
          where: { id: proposta.necessidadeId },
          data: { atendido: { decrement: proposta.quantidadeAceita } },
        })
        await tx.necessidade.updateMany({
          where: { id: proposta.necessidadeId, situacao: 'atendida' },
          data: { situacao: 'aberta' },
        })
      }
      await tx.oferta.updateMany({
        where: { id: proposta.ofertaId, situacao: 'conectada' },
        data:
          proposta.oferta.validade < hoje
            ? { situacao: 'expirada', expiradaEm: agora }
            : { situacao: 'disponivel' },
      })
      const { instituicao } = proposta.necessidade
      return {
        propostaId: id,
        contaId: instituicao.contaId,
        email: instituicao.conta.email,
        produto: proposta.oferta.produto,
      }
    })
  }
}
