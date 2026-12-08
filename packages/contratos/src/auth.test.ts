import { describe, expect, it } from 'vitest'

import { confirmacaoDeEmail, entrada, novaSenha, pedidoDeLink, respostaDaSessao } from './auth.js'

describe('entrada', () => {
  it('CA-2 · tira os espaços das pontas e passa o e-mail para minúsculas', () => {
    // Act
    const resultado = entrada.safeParse({ email: '  Maria@Exemplo.COM ', senha: 'senha-bem-longa' })

    // Assert
    expect(resultado.data).toEqual({ email: 'maria@exemplo.com', senha: 'senha-bem-longa' })
  })

  it('CA-7 · recusa o e-mail vazio com "Campo obrigatório."', () => {
    // Act
    const resultado = entrada.safeParse({ email: '', senha: 'senha-bem-longa' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Campo obrigatório.')
  })

  it('CA-7 · recusa o e-mail em formato inválido com "Informe um e-mail válido."', () => {
    // Act
    const resultado = entrada.safeParse({ email: 'maria-exemplo', senha: 'senha-bem-longa' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Informe um e-mail válido.')
  })

  it('CA-7 · recusa a senha vazia com "Campo obrigatório."', () => {
    // Act
    const resultado = entrada.safeParse({ email: 'maria@exemplo.com', senha: '' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Campo obrigatório.')
  })
})

describe('pedidoDeLink', () => {
  it('CA-19 · aceita o e-mail e o normaliza', () => {
    // Act
    const resultado = pedidoDeLink.safeParse({ email: ' Maria@Exemplo.com' })

    // Assert
    expect(resultado.data).toEqual({ email: 'maria@exemplo.com' })
  })
})

describe('confirmacaoDeEmail', () => {
  it('CA-17 · recusa o token vazio', () => {
    // Act
    const resultado = confirmacaoDeEmail.safeParse({ token: '' })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('novaSenha', () => {
  it('CA-22 · recusa a senha com menos de 10 caracteres', () => {
    // Act
    const resultado = novaSenha.safeParse({ token: 'abc', senha: 'curta' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe(
      'A senha precisa ter pelo menos 10 caracteres.',
    )
  })

  it('CA-20 · aceita token e senha com 10 caracteres', () => {
    // Act
    const resultado = novaSenha.safeParse({ token: 'abc', senha: '1234567890' })

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('limites de tamanho', () => {
  it('recusa a senha com mais de 256 caracteres', () => {
    // Act
    const resultado = entrada.safeParse({ email: 'maria@exemplo.com', senha: 'a'.repeat(257) })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('recusa o token com mais de 128 caracteres', () => {
    // Act
    const resultado = confirmacaoDeEmail.safeParse({ token: 'a'.repeat(129) })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('respostaDaSessao', () => {
  it('CA-1 · aceita só os três perfis', () => {
    // Act
    const resultado = respostaDaSessao.safeParse({ perfil: 'visitante' })

    // Assert
    expect(resultado.success).toBe(false)
  })
})
