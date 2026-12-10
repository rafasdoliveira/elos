import { randomUUID } from 'node:crypto'

import { Injectable, Logger } from '@nestjs/common'
import { hojeEmFortaleza } from '@elos/contratos'

import {
  CotacaoVencida,
  ServicoDeEntregas,
} from '../../compartilhado/entregas/servico-de-entregas.js'
import { inicioDoDia } from '../../compartilhado/formatos.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { AvisosDaEntregaService } from './avisos-da-entrega.service.js'
import {
  INTERVALO_DA_TENTATIVA_MS,
  SELECAO_DA_CHEGADA,
  SITUACOES_DE_FALHA,
  montarPedido,
} from './entrega.js'

// Pede de novo a entrega sem entregador ou cancelada (SPEC-025). Quem tenta é a api, porque o
// serviço de entregas não guarda endereço nem telefone
@Injectable()
export class TentativasDeEntregaService {
  private readonly logger = new Logger(TentativasDeEntregaService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
    private readonly entregas: ServicoDeEntregas,
    private readonly avisos: AvisosDaEntregaService,
  ) {}

  async rodada(agora: Date): Promise<void> {
    const propostas = await this.paraTentar(agora)
    for (const proposta of propostas) {
      try {
        await this.tentar(proposta, agora)
      } catch (erro) {
        // Só o nome: a mensagem do erro pode trazer o corpo do pedido (ADR-014)
        const nome = erro instanceof Error ? erro.name : 'desconhecido'
        this.logger.warn({ erro: nome }, 'Nova tentativa de entrega adiada')
        await this.adiar(proposta.id, agora, erro instanceof CotacaoVencida)
      }
    }
  }

  private paraTentar(agora: Date) {
    return this.prisma.proposta.findMany({
      where: {
        situacao: 'aceita',
        chegada: 'entrega',
        situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
        proximaTentativaEm: { lte: agora },
        telefoneDaEntrega: { not: null },
        oferta: { validade: { gte: inicioDoDia(hojeEmFortaleza(agora)) } },
      },
      select: {
        ...SELECAO_DA_CHEGADA,
        telefoneDaEntrega: true,
        valorConfirmadoEmCentavos: true,
        valorDaEntregaEmCentavos: true,
        referenciaEmEnvio: true,
        esperaAte: true,
        oferta: { select: { ...SELECAO_DA_CHEGADA.oferta.select, produto: true } },
        necessidade: {
          select: {
            instituicao: {
              select: {
                endereco: true,
                cep: true,
                contaId: true,
                conta: { select: { email: true } },
              },
            },
          },
        },
      },
    })
  }

  private async tentar(
    proposta: Awaited<ReturnType<TentativasDeEntregaService['paraTentar']>>[number],
    agora: Date,
  ): Promise<void> {
    const { id, oferta, necessidade } = proposta
    const teto = proposta.valorConfirmadoEmCentavos ?? proposta.valorDaEntregaEmCentavos ?? 0
    const cotacao = await this.entregas.cotar({
      veiculo: oferta.modo as 'moto' | 'carro',
      coleta: { cep: oferta.doador.cep ?? '' },
      entrega: { cep: necessidade.instituicao.cep ?? '' },
    })
    if (cotacao.valorEmCentavos > teto) {
      await this.prisma.proposta.updateMany({
        // A instituição pode ter desistido ou confirmado outro valor durante a cotação (SPEC-026)
        where: {
          id,
          situacao: 'aceita',
          chegada: 'entrega',
          situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
          valorConfirmadoEmCentavos: proposta.valorConfirmadoEmCentavos,
        },
        data: {
          novaCotacaoEmCentavos: cotacao.valorEmCentavos,
          proximaTentativaEm: new Date(agora.getTime() + INTERVALO_DA_TENTATIVA_MS),
        },
      })
      this.registro.registrarSemConta('entrega.acima_do_valor')
      await this.avisarDoValor(proposta, teto, cotacao.valorEmCentavos, agora)
      return
    }

    // Gravada antes do envio: se a resposta se perder, a próxima tentativa repete a referência, e o
    // serviço devolve o mesmo pedido em vez de fazer outro (CA-10). Também fecha a troca pela
    // retirada enquanto o pedido sai (CA-15)
    const referencia = proposta.referenciaEmEnvio ?? randomUUID()
    const reservada = await this.prisma.proposta.updateMany({
      where: {
        id,
        situacao: 'aceita',
        chegada: 'entrega',
        situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
        referenciaEmEnvio: proposta.referenciaEmEnvio,
      },
      data: { referenciaEmEnvio: referencia },
    })
    if (reservada.count === 0) return

    this.registro.registrarSemConta('entrega.nova_tentativa')
    const entrega = await this.entregas.pedir(
      montarPedido(proposta, referencia, cotacao.id, proposta.telefoneDaEntrega ?? ''),
    )
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: { id, referenciaEmEnvio: referencia },
        data: {
          referenciaDaEntrega: referencia,
          referenciaEmEnvio: null,
          codigoDaEntrega: entrega.codigo,
          valorDaEntregaEmCentavos: entrega.valorEmCentavos,
          situacaoDaEntrega: 'recebido',
          avisoDoValorEm: null,
          novaCotacaoEmCentavos: null,
          proximaTentativaEm: null,
        },
      })
      if (count === 0) {
        // Um aviso do pedido chegou antes desta gravação e já o adotou: só falta o valor
        await tx.proposta.updateMany({
          where: { id, referenciaDaEntrega: referencia },
          data: { valorDaEntregaEmCentavos: entrega.valorEmCentavos },
        })
      }
      await tx.situacaoDaEntrega.createMany({
        data: [{ propostaId: id, referencia, situacao: 'recebido', em: agora }],
        skipDuplicates: true,
      })
    })
  }

  // Um e-mail só até um valor ser confirmado ou um pedido sair (SPEC-026, CA-6)
  private async avisarDoValor(
    proposta: Awaited<ReturnType<TentativasDeEntregaService['paraTentar']>>[number],
    confirmado: number,
    novo: number,
    agora: Date,
  ): Promise<void> {
    const { id, esperaAte, oferta, necessidade } = proposta
    if (!esperaAte) return
    const { count } = await this.prisma.proposta.updateMany({
      where: { id, avisoDoValorEm: null, novaCotacaoEmCentavos: novo },
      data: { avisoDoValorEm: agora },
    })
    if (count === 0) return
    const { contaId, conta } = necessidade.instituicao
    await this.avisos.novoValor(
      { propostaId: id, contaId, email: conta.email, produto: oferta.produto },
      { novo, confirmado, esperaAte },
    )
  }

  // A cotação vencida garante que nenhum pedido foi feito; nas outras falhas, ele pode ter sido, e
  // a referência em envio fica
  private async adiar(id: string, agora: Date, semPedido: boolean): Promise<void> {
    await this.prisma.proposta.updateMany({
      where: { id, chegada: 'entrega', situacaoDaEntrega: { in: SITUACOES_DE_FALHA } },
      data: {
        proximaTentativaEm: new Date(agora.getTime() + INTERVALO_DA_TENTATIVA_MS),
        ...(semPedido && { referenciaEmEnvio: null }),
      },
    })
  }
}
