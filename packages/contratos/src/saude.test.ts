import { describe, expect, it } from 'vitest'

import { respostaDaSaude } from './saude.js'

describe('respostaDaSaude', () => {
  it('aceita a api no ar com o banco fora', () => {
    // Act
    const resultado = respostaDaSaude.safeParse({
      situacao: 'ok',
      banco: 'indisponivel',
      versao: 'sha-1a2b3c4',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa situação fora da lista', () => {
    // Act
    const resultado = respostaDaSaude.safeParse({
      situacao: 'talvez',
      banco: 'ok',
      versao: '0.1.0',
    })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('recusa resposta sem a versão da api', () => {
    // Act
    const resultado = respostaDaSaude.safeParse({ situacao: 'ok', banco: 'ok' })

    // Assert
    expect(resultado.success).toBe(false)
  })
})
