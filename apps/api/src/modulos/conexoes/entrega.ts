import type { PedidoDaEntrega } from '@elos/contratos'

// O que o primeiro pedido da entrega (SPEC-019) e as novas tentativas (SPEC-025) têm em comum

export const SITUACOES_DE_FALHA = ['sem-entregador', 'cancelado']
export const INTERVALO_DA_TENTATIVA_MS = 10 * 60 * 1000

export function falhou(situacao: string | null): boolean {
  return situacao !== null && SITUACOES_DE_FALHA.includes(situacao)
}

export const SELECAO_DA_CHEGADA = {
  id: true,
  situacao: true,
  chegada: true,
  entregueEm: true,
  oferta: {
    select: {
      modo: true,
      telefoneParaColeta: true,
      itens: {
        select: {
          quantidade: true,
          pesoDaUnidade: true,
          comprimento: true,
          largura: true,
          altura: true,
          refrigerado: true,
        },
      },
      doador: { select: { endereco: true, cep: true } },
    },
  },
  necessidade: { select: { instituicao: { select: { endereco: true, cep: true } } } },
} as const

interface DadosDoPedido {
  oferta: {
    telefoneParaColeta: string | null
    itens: {
      quantidade: number
      pesoDaUnidade: number
      comprimento: number
      largura: number
      altura: number
    }[]
    doador: { endereco: string; cep: string | null }
  }
  necessidade: { instituicao: { endereco: string; cep: string | null } }
}

// O endereço, o CEP e o telefone de cada ponta, os itens e mais nada (ADR-018, SPEC-019 CA-11)
export function montarPedido(
  { oferta, necessidade }: DadosDoPedido,
  referencia: string,
  cotacao: string,
  telefone: string,
): PedidoDaEntrega {
  return {
    referencia,
    cotacao,
    coleta: {
      endereco: oferta.doador.endereco,
      cep: oferta.doador.cep ?? '',
      contato: oferta.telefoneParaColeta ?? '',
    },
    entrega: {
      endereco: necessidade.instituicao.endereco,
      cep: necessidade.instituicao.cep ?? '',
      contato: telefone,
    },
    itens: {
      volumes: oferta.itens.reduce((soma, item) => soma + item.quantidade, 0),
      pesoEmKg: oferta.itens.reduce((soma, item) => soma + item.quantidade * item.pesoDaUnidade, 0),
      volumeEmM3: oferta.itens.reduce(
        (soma, item) =>
          soma + (item.quantidade * item.comprimento * item.largura * item.altura) / 1_000_000,
        0,
      ),
    },
  }
}
