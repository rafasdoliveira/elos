import { distanciaEmDecimos, valorEmCentavos } from './calculo.js'

const CARRO = { baseEmCentavos: 1200, porKmEmCentavos: 307 }
const MOTO = { baseEmCentavos: 600, porKmEmCentavos: 122 }

describe('distanciaEmDecimos', () => {
  it('CA-1 · dá 6,7 km para o exemplo da spec', () => {
    // Act
    const decimos = distanciaEmDecimos('60110000', '60115150')

    // Assert
    expect(decimos).toBe(67)
  })

  it('CA-3 · dá 1,6 km para dois CEPs iguais', () => {
    // Act
    const decimos = distanciaEmDecimos('60110000', '60110000')

    // Assert
    expect(decimos).toBe(16)
  })

  it('CA-3 · dá a mesma distância com os CEPs trocados', () => {
    // Act
    const decimos = distanciaEmDecimos('60115150', '60110000')

    // Assert
    expect(decimos).toBe(67)
  })

  // Os pares somam um múltiplo de 10, para o decimal ser zero
  it.each([
    ['00000000', '00000019', 30],
    ['00000000', '00000901', 30],
    ['00000000', '00009100', 60],
    ['00000000', '00091000', 120],
    ['00000000', '00910000', 250],
    ['00000000', '09100000', 500],
    ['00000000', '91000000', 500],
  ])('CA-1 · usa a faixa dos dígitos iguais entre %s e %s', (coleta, entrega, esperado) => {
    // Act
    const decimos = distanciaEmDecimos(coleta, entrega)

    // Assert
    expect(decimos).toBe(esperado)
  })
})

describe('valorEmCentavos', () => {
  it('CA-1 · cobra R$ 32,57 de carro por 6,7 km', () => {
    // Act
    const valor = valorEmCentavos(CARRO, 67)

    // Assert
    expect(valor).toBe(3257)
  })

  it('CA-2 · cobra R$ 14,17 de moto por 6,7 km', () => {
    // Act
    const valor = valorEmCentavos(MOTO, 67)

    // Assert
    expect(valor).toBe(1417)
  })

  it('CA-1 · arredonda meio centavo para cima', () => {
    // Act
    const valor = valorEmCentavos({ baseEmCentavos: 0, porKmEmCentavos: 5 }, 1)

    // Assert
    expect(valor).toBe(1)
  })
})
