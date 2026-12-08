import { segredoDoJwt } from './sessao.module.js'

describe('segredoDoJwt', () => {
  it('recusa o segredo vazio, como vem do .env.example', () => {
    // Act
    const acao = () => segredoDoJwt('')

    // Assert
    expect(acao).toThrow('JWT_SEGREDO precisa ter pelo menos 32 caracteres (ver o .env.example).')
  })

  it('recusa o segredo com menos de 32 caracteres', () => {
    // Act
    const acao = () => segredoDoJwt('curto-demais')

    // Assert
    expect(acao).toThrow()
  })

  it('aceita o segredo com 32 caracteres ou mais', () => {
    // Act
    const segredo = segredoDoJwt('x'.repeat(32))

    // Assert
    expect(segredo).toBe('x'.repeat(32))
  })
})
