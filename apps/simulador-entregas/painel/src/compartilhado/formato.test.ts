import { emDataHora, emReais } from './formato'

describe('formato', () => {
  it('mostra o valor em reais', () => {
    // Act
    const texto = emReais(1983)

    // Assert
    expect(texto.replace(/\s/g, ' ')).toBe('R$ 19,83')
  })

  it('mostra a data e a hora no fuso de Fortaleza', () => {
    // Act
    const texto = emDataHora('2026-12-10T15:05:00.000Z')

    // Assert
    expect(texto).toBe('10/12/2026, 12:05')
  })
})
