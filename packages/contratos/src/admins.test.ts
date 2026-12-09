import { describe, expect, it } from 'vitest'

import { administradores, aceiteDoConvite, conviteDeAdmin } from './admins.js'

describe('conviteDeAdmin', () => {
  it('CA-2 · aceita o e-mail e o grava em minúsculas', () => {
    // Act
    const resultado = conviteDeAdmin.parse({ email: ' Nova.Admin@Exemplo.org ' })

    // Assert
    expect(resultado).toEqual({ email: 'nova.admin@exemplo.org' })
  })

  it.each([
    ['vazio', '', 'Campo obrigatório.'],
    ['sem arroba', 'nova-admin.exemplo.org', 'Informe um e-mail válido.'],
  ])('CA-5 · recusa o e-mail %s com a mensagem do campo', (_caso, email, mensagem) => {
    // Act
    const resultado = conviteDeAdmin.safeParse({ email })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe(mensagem)
  })
})

describe('aceiteDoConvite', () => {
  it('CA-6 · aceita o token e a senha de 10 caracteres', () => {
    // Act
    const resultado = aceiteDoConvite.safeParse({ token: 'abc', senha: 'senha-de-10' })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-8 · recusa a senha curta com a mensagem do campo', () => {
    // Act
    const resultado = aceiteDoConvite.safeParse({ token: 'abc', senha: 'curta' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe(
      'A senha precisa ter pelo menos 10 caracteres.',
    )
  })
})

describe('administradores', () => {
  it('CA-10 · aceita ativos, desativados e convites pendentes, com a própria conta marcada', () => {
    // Act
    const resultado = administradores.safeParse([
      {
        id: '0f1e2d3c-4b5a-4968-8776-655443322110',
        email: 'a@exemplo.org',
        situacao: 'ativo',
        voce: true,
      },
      {
        id: '1f1e2d3c-4b5a-4968-8776-655443322110',
        email: 'b@exemplo.org',
        situacao: 'desativado',
        voce: false,
      },
      {
        id: '2f1e2d3c-4b5a-4968-8776-655443322110',
        email: 'c@exemplo.org',
        situacao: 'convite-pendente',
        voce: false,
      },
    ])

    // Assert
    expect(resultado.success).toBe(true)
  })
})
