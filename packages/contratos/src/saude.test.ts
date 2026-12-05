import { describe, expect, it } from 'vitest'

import { respostaDaSaude } from './saude.js'

describe('respostaDaSaude', () => {
  it('aceita a api no ar com o banco fora', () => {
    // Act
    const resultado = respostaDaSaude.safeParse({ situacao: 'ok', banco: 'indisponivel' })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa situação fora da lista', () => {
    // Act
    const resultado = respostaDaSaude.safeParse({ situacao: 'talvez', banco: 'ok' })

    // Assert
    expect(resultado.success).toBe(false)
  })
})
