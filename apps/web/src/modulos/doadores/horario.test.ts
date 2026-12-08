import { horaEmFortaleza } from './horario'

describe('horaEmFortaleza', () => {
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
