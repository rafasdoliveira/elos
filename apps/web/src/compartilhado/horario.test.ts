import { dataEHoraEmFortaleza, dataEmFortaleza, horaEmFortaleza, tempoQueFalta } from './horario'

describe('horaEmFortaleza (SPEC-001)', () => {
  it.each([
    ['2026-12-08T17:30:00.000Z', '14:30'],
    ['2026-12-09T02:05:00.000Z', '23:05'],
    ['2026-12-09T03:00:00.000Z', '00:00'],
  ])('CA-14 · mostra %s como %s, no horário de Fortaleza', (iso, esperado) => {
    // Arrange e Act
    const hora = horaEmFortaleza(iso)

    // Assert
    expect(hora).toBe(esperado)
  })
})

describe('dataEHoraEmFortaleza (SPEC-003)', () => {
  it.each([
    ['2026-12-08T17:30:00.000Z', '08/12/2026 14:30'],
    ['2026-12-09T02:05:00.000Z', '08/12/2026 23:05'],
  ])('CA-1 · mostra %s como %s, com a data, no horário de Fortaleza', (iso, esperado) => {
    // Act
    const dataEHora = dataEHoraEmFortaleza(iso)

    // Assert
    expect(dataEHora).toBe(esperado)
  })
})

describe('dataEmFortaleza (SPEC-006)', () => {
  it('CA-14 · às 00:30 UTC ainda é o dia anterior em Fortaleza', () => {
    // Act
    const data = dataEmFortaleza('2026-12-11T00:30:00.000Z')

    // Assert
    expect(data).toBe('10/12/2026')
  })
})

describe('tempoQueFalta', () => {
  it.each([
    ['2026-12-11T12:00:00.000Z', undefined],
    ['2026-12-11T12:59:00.000Z', 'falta menos de 1 h'],
    ['2026-12-11T13:30:00.000Z', 'falta 1 h'],
    ['2026-12-13T11:00:00.000Z', 'faltam 47 h'],
    ['2026-12-13T12:00:00.000Z', 'faltam 2 dias'],
  ])('ao meio-dia de 11/12, o prazo %s mostra "%s"', (prazo, esperado) => {
    // Act
    const texto = tempoQueFalta(prazo, Date.parse('2026-12-11T12:00:00.000Z'))

    // Assert
    expect(texto).toBe(esperado)
  })
})
