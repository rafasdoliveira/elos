import { dataEHoraEmFortaleza, dataEmFortaleza, horaEmFortaleza } from './horario'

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
