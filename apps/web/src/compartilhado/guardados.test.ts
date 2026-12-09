import { apagarTudoGuardado, guardar, lerGuardado } from './guardados'

const AGORA = Date.parse('2026-12-09T12:41:00.000Z')
const HORA = 60 * 60 * 1000

describe('guardados (SPEC-018)', () => {
  it('CA-7 · a cópia de 24 horas atrás ainda vale', () => {
    // Arrange
    guardar('ofertas', [1], new Date(AGORA - 24 * HORA))

    // Act
    const guardado = lerGuardado('ofertas', AGORA)

    // Assert
    expect(guardado?.dados).toEqual([1])
  })

  it('CA-7 · a cópia vencida é apagada ao ser lida', () => {
    // Arrange
    guardar('ofertas', [1], new Date(AGORA - 24 * HORA - 1))

    // Act
    const guardado = lerGuardado('ofertas', AGORA)

    // Assert
    expect(guardado).toBeNull()
    expect(localStorage.getItem('elos:ofertas')).toBeNull()
  })

  it('a cópia corrompida é tratada como ausente', () => {
    // Arrange
    localStorage.setItem('elos:propostas', '{')

    // Act
    const guardado = lerGuardado('propostas', AGORA)

    // Assert
    expect(guardado).toBeNull()
  })

  it('CA-9 · apagar tudo leva só o que é do Elos', () => {
    // Arrange
    guardar('propostas', [])
    guardar(`retirada:abc`, { codigo: 'K7Q258' })
    localStorage.setItem('outro-site', 'fica')

    // Act
    apagarTudoGuardado()

    // Assert
    expect(Object.keys(localStorage)).toEqual(['outro-site'])
  })
})
