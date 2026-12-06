import { describe, expect, it } from 'vitest'

import { respostaDeErro } from './erro.js'

describe('respostaDeErro', () => {
  it('aceita o erro com status, mensagem e trace id', () => {
    // Act
    const resultado = respostaDeErro.safeParse({
      status: 404,
      mensagem: 'Recurso não encontrado.',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa o erro sem trace id', () => {
    // Act
    const resultado = respostaDeErro.safeParse({ status: 500, mensagem: 'Erro interno.' })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('recusa trace id fora do formato de 32 hexadecimais', () => {
    // Act
    const resultado = respostaDeErro.safeParse({
      status: 500,
      mensagem: 'Erro interno.',
      traceId: 'qualquer-coisa',
    })

    // Assert
    expect(resultado.success).toBe(false)
  })
})
