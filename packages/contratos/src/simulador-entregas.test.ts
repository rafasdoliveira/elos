import { describe, expect, it } from 'vitest'

import {
  configuracaoDaSimulacao,
  SITUACOES_FINAIS_DO_PEDIDO,
  detalheDoPedidoDoOperador,
  entradaDoOperador,
  eventoDoPedidoDeEntrega,
  novoPedidoDeEntrega,
  pedidoDeCotacao,
} from './simulador-entregas.js'

const COTACAO = {
  veiculo: 'carro',
  coleta: { cep: '60110-000' },
  entrega: { cep: '60115160' },
}

const PONTO = { endereco: 'Rua Exemplo, 120', cep: '60110-000', contato: '(85) 90000-0001' }

const PEDIDO = {
  cotacao: 'b3f1a1de-7a55-4c39-9d0e-0a8f2f6c1c11',
  referencia: 'ent_51c9e2',
  coleta: PONTO,
  entrega: { ...PONTO, cep: '60115-160' },
  itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
}

describe('pedidoDeCotacao', () => {
  it('CA-3 · lê o CEP com ou sem hífen do mesmo jeito', () => {
    // Act
    const resultado = pedidoDeCotacao.parse(COTACAO)

    // Assert
    expect(resultado.coleta.cep).toBe('60110000')
    expect(resultado.entrega.cep).toBe('60115160')
  })

  it.each([
    ['CEP com 7 dígitos', { ...COTACAO, coleta: { cep: '6011000' } }],
    ['CEP com letra', { ...COTACAO, entrega: { cep: '60115-16A' } }],
    ['veículo fora da lista', { ...COTACAO, veiculo: 'caminhao' }],
    ['entrega ausente', { ...COTACAO, entrega: undefined }],
  ])('CA-4 · recusa a cotação com %s', (_caso, corpo) => {
    // Act
    const resultado = pedidoDeCotacao.safeParse(corpo)

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('novoPedidoDeEntrega', () => {
  it('CA-5 · aceita o pedido completo', () => {
    // Act
    const resultado = novoPedidoDeEntrega.safeParse(PEDIDO)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it.each([
    ['razaoSocial no pedido', { ...PEDIDO, razaoSocial: 'Padaria Exemplo' }],
    ['cnpj num ponto', { ...PEDIDO, coleta: { ...PONTO, cnpj: '00000000000000' } }],
    ['nome nos itens', { ...PEDIDO, itens: { ...PEDIDO.itens, nome: 'Pão' } }],
    ['coleta sem endereço', { ...PEDIDO, coleta: { ...PONTO, endereco: '  ' } }],
    ['entrega sem contato', { ...PEDIDO, entrega: { ...PONTO, contato: undefined } }],
    ['CNPJ no lugar do telefone', { ...PEDIDO, coleta: { ...PONTO, contato: '00000000000191' } }],
    ['referência com 65 caracteres', { ...PEDIDO, referencia: 'a'.repeat(65) }],
    ['zero volumes', { ...PEDIDO, itens: { ...PEDIDO.itens, volumes: 0 } }],
  ])('CA-9 · recusa o pedido com %s', (_caso, corpo) => {
    // Act
    const resultado = novoPedidoDeEntrega.safeParse(corpo)

    // Assert
    expect(resultado.success).toBe(false)
  })
})

const EVENTO = {
  id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
  pedido: 'ENT-K7Q2',
  referencia: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
  situacao: 'cancelado',
  motivoDoCancelamento: 'entregador',
  em: '2026-12-10T12:00:00.000Z',
}

describe('eventoDoPedidoDeEntrega (SPEC-023)', () => {
  it('CA-1 · aceita o evento com o id, o pedido, a referência, a situação e o momento', () => {
    // Act
    const resultado = eventoDoPedidoDeEntrega.safeParse(EVENTO)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it.each([
    ['o endereço', { endereco: 'Rua Exemplo, 120' }],
    ['o contato', { contato: '(85) 90000-0001' }],
  ])('CA-1 · recusa o evento com %s', (_campo, extra) => {
    // Act
    const resultado = eventoDoPedidoDeEntrega.safeParse({ ...EVENTO, ...extra })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it.each([
    ['sem id', { id: undefined }],
    ['com o id fora do formato', { id: 'evento-1' }],
    ['com a situação desconhecida', { situacao: 'perdido' }],
    ['com o pedido fora do formato', { pedido: 'K7Q2' }],
  ])('CA-10 · recusa o evento %s', (_caso, mudanca) => {
    // Act
    const resultado = eventoDoPedidoDeEntrega.safeParse({ ...EVENTO, ...mudanca })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('coletaPrevistaEm no evento e no pedido (SPEC-028)', () => {
  it('CA-1 · o evento aceita a previsão da coleta', () => {
    // Act
    const resultado = eventoDoPedidoDeEntrega.safeParse({
      ...EVENTO,
      situacao: 'entregador-designado',
      coletaPrevistaEm: '2026-12-10T13:10:00.000Z',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-1 · o evento continua válido sem a previsão', () => {
    // Act
    const resultado = eventoDoPedidoDeEntrega.safeParse(EVENTO)

    // Assert
    expect(resultado.data).not.toHaveProperty('coletaPrevistaEm')
  })

  it('CA-1 · o evento recusa a previsão fora do formato de data', () => {
    // Act
    const resultado = eventoDoPedidoDeEntrega.safeParse({ ...EVENTO, coletaPrevistaEm: '10:10' })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('detalheDoPedidoDoOperador (SPEC-024)', () => {
  const DETALHE = {
    id: 'ENT-K7Q2',
    situacao: 'recebido',
    veiculo: 'carro',
    distanciaEmKm: 6.7,
    valorEmCentavos: 1983,
    itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
    coleta: PONTO,
    entrega: null,
    historico: [{ situacao: 'recebido', em: '2026-12-10T12:00:00.000Z' }],
    avisos: [],
  }

  it('CA-13 · aceita os pontos com endereço, CEP e contato, ou vazios depois da limpeza', () => {
    // Act
    const resultado = detalheDoPedidoDoOperador.safeParse(DETALHE)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it.each([
    ['o nome no ponto', { coleta: { ...PONTO, nome: 'Padaria Exemplo' } }],
    ['o CNPJ no pedido', { cnpj: '00.000.000/0001-00' }],
  ])('CA-13 · recusa %s', (_caso, mudanca) => {
    // Act
    const resultado = detalheDoPedidoDoOperador.safeParse({ ...DETALHE, ...mudanca })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('entradaDoOperador (SPEC-024)', () => {
  it.each([
    ['sem usuário', { usuario: '  ', senha: 'x' }],
    ['sem senha', { usuario: 'operador', senha: '' }],
  ])('CA-2 · recusa a entrada %s', (_caso, dados) => {
    // Act
    const resultado = entradaDoOperador.safeParse(dados)

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('situações finais do pedido (SPEC-024)', () => {
  it('são entregue, sem entregador e cancelado', () => {
    // Assert
    expect([...SITUACOES_FINAIS_DO_PEDIDO].sort()).toEqual([
      'cancelado',
      'entregue',
      'sem-entregador',
    ])
  })
})

describe('configuracaoDaSimulacao', () => {
  const CONFIGURACAO = {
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
  }
  const { tarifas } = CONFIGURACAO

  function comMoto(tarifa: object) {
    return { tarifas: { ...tarifas, moto: { ...tarifas.moto, ...tarifa } } }
  }

  it.each([
    ['os valores iniciais', {}],
    ['os tempos no mínimo', { minutosAteDesignar: 0, minutosAteColeta: 0, minutosAteEntrega: 0 }],
    ['um tempo no máximo', { minutosAteEntrega: 1440 }],
    ['as falhas nos extremos', { falhaSemEntregador: 0, falhaCancelamento: 100 }],
    ['a tarifa no mínimo', comMoto({ baseEmCentavos: 1, porKmEmCentavos: 0, prazoEmMinutos: 1 })],
    [
      'a tarifa no máximo',
      comMoto({ baseEmCentavos: 100_000, porKmEmCentavos: 10_000, prazoEmMinutos: 1440 }),
    ],
  ])('CA-2 · aceita %s', (_caso, dados) => {
    // Act
    const resultado = configuracaoDaSimulacao.safeParse({ ...CONFIGURACAO, ...dados })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it.each([
    ['tempo negativo', { minutosAteDesignar: -1 }],
    ['tempo acima de um dia', { minutosAteColeta: 1441 }],
    ['tempo quebrado', { minutosAteEntrega: 1.5 }],
    ['falha negativa', { falhaSemEntregador: -1 }],
    ['falha acima de 100%', { falhaCancelamento: 101 }],
    ['modo manual em texto', { modoManual: 'sim' }],
    ['tarifa base zerada', comMoto({ baseEmCentavos: 0 })],
    ['tarifa base acima do limite', comMoto({ baseEmCentavos: 100_001 })],
    ['valor por km negativo', comMoto({ porKmEmCentavos: -1 })],
    ['valor por km acima do limite', comMoto({ porKmEmCentavos: 10_001 })],
    ['prazo zerado', comMoto({ prazoEmMinutos: 0 })],
    ['prazo acima de um dia', comMoto({ prazoEmMinutos: 1441 })],
    ['campo a mais', { segredo: 'x' }],
    ['campo a mais na tarifa', comMoto({ taxa: 1 })],
    ['campo a menos', { modoManual: undefined }],
    ['veículo a menos', { tarifas: { moto: tarifas.moto } }],
  ])('CA-6 · recusa %s', (_caso, dados) => {
    // Act
    const resultado = configuracaoDaSimulacao.safeParse({ ...CONFIGURACAO, ...dados })

    // Assert
    expect(resultado.success).toBe(false)
  })
})
