import { dataDaValidade, itensPorExtenso } from './formato'

describe('formato das ofertas (SPEC-008)', () => {
  it('CA-1 · mostra a validade como dd/mm/aaaa', () => {
    // Act
    const data = dataDaValidade('2026-12-09')

    // Assert
    expect(data).toBe('09/12/2026')
  })

  it('CA-1 · escreve "1 item" no singular', () => {
    // Act
    const texto = itensPorExtenso(1)

    // Assert
    expect(texto).toBe('1 item')
  })

  it('CA-1 · escreve "3 itens" no plural', () => {
    // Act
    const texto = itensPorExtenso(3)

    // Assert
    expect(texto).toBe('3 itens')
  })
})
