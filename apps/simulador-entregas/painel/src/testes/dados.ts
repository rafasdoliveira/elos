import type {
  AvisoDoPedido,
  DetalheDoPedidoDoOperador,
  PedidoNaListaDoOperador,
  PedidosDoOperador,
  RespostaDaConfiguracao,
} from '@elos/contratos'

// Só dados fictícios (AGENTS.md)
export const TRACE_ID = '0af7651916cd43dd8448eb211c80319c'

export function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

export const SESSAO = { status: 200, corpo: { usuario: 'operador' } }

export function pedidoNaLista(
  dados: Partial<PedidoNaListaDoOperador> = {},
): PedidoNaListaDoOperador {
  return {
    id: 'ENT-K7Q2',
    situacao: 'recebido',
    veiculo: 'carro',
    valorEmCentavos: 1983,
    recebidoEm: '2026-12-10T15:05:00.000Z',
    situacaoDesde: '2026-12-10T15:07:00.000Z',
    ...dados,
  }
}

export function lista(dados: Partial<PedidosDoOperador> = {}): PedidosDoOperador {
  return {
    metricas: { emAndamento: 1, entregues: 0, comFalha: 0, avisosEsgotados: 0 },
    pedidos: [pedidoNaLista()],
    temMais: false,
    ...dados,
  }
}

export function aviso(dados: Partial<AvisoDoPedido> = {}): AvisoDoPedido {
  return {
    id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
    situacao: 'entregador-designado',
    em: '2026-12-10T15:07:00.000Z',
    envio: 'entregue',
    proximaEm: null,
    tentativas: [{ numero: 1, em: '2026-12-10T15:07:00.000Z', status: 200 }],
    ...dados,
  }
}

export function detalhe(dados: Partial<DetalheDoPedidoDoOperador> = {}): DetalheDoPedidoDoOperador {
  return {
    id: 'ENT-K7Q2',
    situacao: 'recebido',
    veiculo: 'carro',
    distanciaEmKm: 6.7,
    valorEmCentavos: 1983,
    itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
    coleta: {
      endereco: 'Rua Exemplo das Flores, 120',
      cep: '60110000',
      contato: '(85) 90000-0001',
    },
    entrega: { endereco: 'Av. Exemplo, 455', cep: '60115150', contato: '(85) 90000-0002' },
    historico: [{ situacao: 'recebido', em: '2026-12-10T15:05:00.000Z' }],
    avisos: [],
    ...dados,
  }
}

export function configuracao(dados: Partial<RespostaDaConfiguracao> = {}): RespostaDaConfiguracao {
  return {
    modoManual: false,
    minutosAteDesignar: 2,
    minutosAteColeta: 10,
    minutosAteEntrega: 30,
    falhaSemEntregador: 10,
    falhaCancelamento: 5,
    tarifas: {
      moto: { baseEmCentavos: 600, porKmEmCentavos: 122, prazoEmMinutos: 40 },
      carro: { baseEmCentavos: 1200, porKmEmCentavos: 307, prazoEmMinutos: 70 },
    },
    urlDoWebhook: 'http://entregas.exemplo.test/provedor/eventos',
    ...dados,
  }
}
