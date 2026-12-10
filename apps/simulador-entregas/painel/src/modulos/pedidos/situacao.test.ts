import { podeAvancar } from './situacao'

describe('podeAvancar', () => {
  it.each(['recebido', 'entregador-designado', 'coletado', 'a-caminho-da-entrega'] as const)(
    'CA-19 · o pedido em %s pode avançar',
    (situacao) => {
      // Act
      const resultado = podeAvancar(situacao)

      // Assert
      expect(resultado).toBe(true)
    },
  )

  it.each(['entregue', 'sem-entregador', 'cancelado'] as const)(
    'CA-19 · o pedido em %s já terminou',
    (situacao) => {
      // Act
      const resultado = podeAvancar(situacao)

      // Assert
      expect(resultado).toBe(false)
    },
  )
})
