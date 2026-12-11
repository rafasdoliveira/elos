import { describe, expect, it } from 'vitest'

import { respostaDaConsultaDoCnpj } from './doadores.js'
import { cadastroDeInstituicao, naturezaAceita } from './instituicoes.js'

const cadastroValido = {
  cnpj: '11.222.333/0001-81',
  frente: 'alimentacao',
  responsavel: 'Maria Exemplo',
  email: 'contato@ong-exemplo.org.br',
  senha: 'senha-bem-longa',
  aceiteDosTermos: true,
}

function mensagens(entrada: unknown): string[] {
  return (
    cadastroDeInstituicao.safeParse(entrada).error?.issues.map((problema) => problema.message) ?? []
  )
}

describe('naturezaAceita', () => {
  it.each(['3069', '3204', '3220', '3301', '3999'])(
    'CA-4 · aceita a natureza jurídica %s da tabela',
    (codigo) => {
      // Act
      const aceita = naturezaAceita(codigo)

      // Assert
      expect(aceita).toBe(true)
    },
  )

  it.each(['2062', '3034', '3131', '3115', '3000'])(
    'CA-3 · recusa a natureza jurídica %s, fora da tabela',
    (codigo) => {
      // Act
      const aceita = naturezaAceita(codigo)

      // Assert
      expect(aceita).toBe(false)
    },
  )
})

describe('respostaDaConsultaDoCnpj', () => {
  it('CA-3 · aceita o resultado natureza-recusada', () => {
    // Act
    const resultado = respostaDaConsultaDoCnpj.safeParse({ resultado: 'natureza-recusada' })

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('cadastroDeInstituicao', () => {
  it('CA-15 · aceita o cadastro de alimentação sem o responsável técnico', () => {
    // Act
    const resultado = cadastroDeInstituicao.safeParse(cadastroValido)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-11 · recusa o cadastro sem a frente com "Campo obrigatório."', () => {
    // Act
    const resultado = mensagens({ ...cadastroValido, frente: undefined })

    // Assert
    expect(resultado).toEqual(['Campo obrigatório.'])
  })

  it('CA-12 · recusa o cadastro de saúde sem o responsável técnico e o registro', () => {
    // Act
    const resultado = cadastroDeInstituicao.safeParse({ ...cadastroValido, frente: 'saude' })

    // Assert
    expect(resultado.error?.issues.map(({ path, message }) => [path.join('.'), message])).toEqual([
      ['responsavelTecnico', 'Campo obrigatório.'],
      ['registroNoConselho', 'Campo obrigatório.'],
    ])
  })

  it('CA-12 · recusa o responsável técnico só com espaços na frente de saúde', () => {
    // Act
    const resultado = mensagens({
      ...cadastroValido,
      frente: 'saude',
      responsavelTecnico: '   ',
      registroNoConselho: 'CRF-CE 12345',
    })

    // Assert
    expect(resultado).toEqual(['Campo obrigatório.'])
  })

  it('CA-12 · aceita o cadastro de saúde com o responsável técnico e o registro', () => {
    // Act
    const resultado = cadastroDeInstituicao.safeParse({
      ...cadastroValido,
      frente: 'saude',
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-13 · aceita os campos do responsável técnico fora da frente de saúde', () => {
    // Act
    const resultado = cadastroDeInstituicao.safeParse({
      ...cadastroValido,
      frente: 'assistencia-social',
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-17 · recusa o cadastro sem o aceite dos termos', () => {
    // Act
    const resultado = cadastroDeInstituicao.safeParse({ ...cadastroValido, aceiteDosTermos: false })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('CA-18 · recusa a senha curta, o e-mail inválido e o responsável vazio', () => {
    // Act
    const resultado = mensagens({
      ...cadastroValido,
      senha: 'curta',
      email: 'sem-arroba',
      responsavel: ' ',
    })

    // Assert
    expect(resultado.sort()).toEqual(
      [
        'A senha precisa ter pelo menos 10 caracteres.',
        'Campo obrigatório.',
        'Informe um e-mail válido.',
      ].sort(),
    )
  })
})

describe('limites do cadastro de instituição (#275)', () => {
  it.each([
    ['responsavelTecnico', 120],
    ['registroNoConselho', 40],
  ] as const)('recusa %s acima de %i caracteres com "Use até N caracteres."', (campo, maximo) => {
    // Act
    const resultado = mensagens({
      ...cadastroValido,
      frente: 'saude',
      responsavelTecnico: 'Ana Exemplo',
      registroNoConselho: 'CRF-CE 0000',
      [campo]: 'a'.repeat(maximo + 1),
    })

    // Assert
    expect(resultado).toContain(`Use até ${maximo} caracteres.`)
  })
})
