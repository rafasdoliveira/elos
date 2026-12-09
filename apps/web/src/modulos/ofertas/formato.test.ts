import { dataDaValidade, itensPorExtenso, temDestino } from './formato'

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

describe('destino das ofertas (SPEC-020)', () => {
  it.each([
    ['CA-1', 'conectada'],
    ['CA-2', 'concluida'],
  ] as const)('%s · a oferta %s tem destino', (_criterio, situacao) => {
    // Act
    const resultado = temDestino(situacao)

    // Assert
    expect(resultado).toBe(true)
  })

  it.each(['disponivel', 'em-proposta', 'expirada', 'cancelada'] as const)(
    'CA-3 · a oferta %s não tem destino',
    (situacao) => {
      // Act
      const resultado = temDestino(situacao)

      // Assert
      expect(resultado).toBe(false)
    },
  )
})
