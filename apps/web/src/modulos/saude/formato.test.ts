import { versaoParaMostrar } from './formato'

describe('versaoParaMostrar', () => {
  it.each([
    ['sha-5efc487', 'Versão 0.4.1 · 5efc487'],
    ['0.5.0', 'Versão 0.5.0'],
    ['desenvolvimento', 'Versão desenvolvimento'],
  ])('a api em %s mostra "%s"', (versaoNoAr, esperado) => {
    // Act
    const texto = `Versão ${versaoParaMostrar(versaoNoAr, '0.4.1')}`

    // Assert
    expect(texto).toBe(esperado)
  })

  it('sem o número informado, usa o do package.json do web', () => {
    // Act
    const texto = versaoParaMostrar('sha-5efc487')

    // Assert
    expect(texto).toMatch(/^\d+\.\d+\.\d+ · 5efc487$/)
  })
})
