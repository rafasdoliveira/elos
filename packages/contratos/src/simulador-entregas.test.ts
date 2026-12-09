import { describe, expect, it } from 'vitest'

import { novoPedidoDeEntrega, pedidoDeCotacao } from './simulador-entregas.js'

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
