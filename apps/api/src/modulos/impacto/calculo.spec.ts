import { periodoDaPlataforma, periodoProprio, type DoacaoConcluida } from './calculo.js'

function doacao(i: number, dados: Partial<DoacaoConcluida> = {}): DoacaoConcluida {
  return {
    doadorId: `d${i}`,
    instituicaoId: `i${i}`,
    categoria: 'alimentos',
    kg: 10,
    mes: '2026-12',
    ...dados,
  }
}

const seis = (dados: Partial<DoacaoConcluida> = {}) =>
  Array.from({ length: 6 }, (_, i) => doacao(i, dados))

describe('periodoDaPlataforma (SPEC-014)', () => {
  it('CA-1 · com 6 instituições e 6 doadores, mostra os totais e os kg por categoria', () => {
    // Act
    const periodo = periodoDaPlataforma(seis({ kg: 20.08 }))

    // Assert
    expect(periodo).toEqual({
      emFormacao: false,
      doacoes: 6,
      instituicoes: 6,
      doadores: 6,
      categorias: [{ categoria: 'alimentos', kg: 120.5 }],
    })
  })

  it('CA-2 · com 4 instituições, mesmo com 6 doadores, fica em formação', () => {
    // Arrange
    const doacoes = seis().map((d, i) => ({ ...d, instituicaoId: `i${i % 4}` }))

    // Act
    const periodo = periodoDaPlataforma(doacoes)

    // Assert
    expect(periodo).toEqual({ emFormacao: true })
  })

  it('CA-2 · com 4 doadores, mesmo com 6 instituições, fica em formação', () => {
    // Arrange
    const doacoes = seis().map((d, i) => ({ ...d, doadorId: `d${i % 4}` }))

    // Act
    const periodo = periodoDaPlataforma(doacoes)

    // Assert
    expect(periodo).toEqual({ emFormacao: true })
  })

  it('CA-3 · a categoria abaixo do mínimo vem sem kg, e as outras com', () => {
    // Arrange
    const doacoes = [...seis(), doacao(0, { categoria: 'higiene', kg: 3 })]

    // Act
    const periodo = periodoDaPlataforma(doacoes)

    // Assert
    expect(periodo).toMatchObject({
      categorias: [{ categoria: 'alimentos', kg: 60 }, { categoria: 'higiene' }],
    })
  })

  it('CA-4 · sem nenhuma doação, fica em formação', () => {
    // Act
    const periodo = periodoDaPlataforma([])

    // Assert
    expect(periodo).toEqual({ emFormacao: true })
  })
})

describe('periodoProprio (SPEC-015 e SPEC-016)', () => {
  it('CA-1 · soma as doações e os kg de cada categoria, sem mínimo', () => {
    // Act
    const periodo = periodoProprio([
      doacao(0, { kg: 5 }),
      doacao(1, { kg: 2.5 }),
      doacao(2, { categoria: 'higiene', kg: 1 }),
    ])

    // Assert
    expect(periodo).toEqual({
      doacoes: 3,
      categorias: [
        { categoria: 'alimentos', kg: 7.5 },
        { categoria: 'higiene', kg: 1 },
      ],
    })
  })

  it('CA-3 · sem doação, vem zerado', () => {
    // Act
    const periodo = periodoProprio([])

    // Assert
    expect(periodo).toEqual({ doacoes: 0, categorias: [] })
  })
})
