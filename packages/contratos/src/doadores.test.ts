import { describe, expect, it } from 'vitest'

import { cadastroDeDoador, cnpj, respostaDaConsultaDoCnpj } from './doadores.js'

const cadastroValido = {
  cnpj: '11.222.333/0001-81',
  responsavel: 'Maria Exemplo',
  email: 'contato@padaria-exemplo.com.br',
  senha: 'senha-bem-longa',
  aceiteDosTermos: true,
}

describe('cnpj', () => {
  it('CA-2 · aceita CNPJ numérico com máscara e devolve só os caracteres', () => {
    // Act
    const resultado = cnpj.safeParse('11.222.333/0001-81')

    // Assert
    expect(resultado.data).toBe('11222333000181')
  })

  it('CA-2 · aceita CNPJ alfanumérico em minúsculas e devolve em maiúsculas', () => {
    // Act
    const resultado = cnpj.safeParse('12.abc.345/01de-35')

    // Assert
    expect(resultado.data).toBe('12ABC34501DE35')
  })

  it('CA-2 · recusa CNPJ com o dígito verificador errado', () => {
    // Act
    const resultado = cnpj.safeParse('11.222.333/0001-82')

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('CNPJ inválido. Confira os números.')
  })

  it('CA-2 · recusa CNPJ alfanumérico com o dígito verificador errado', () => {
    // Act
    const resultado = cnpj.safeParse('12ABC34501DE36')

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('CA-2 · recusa CNPJ com todos os dígitos iguais', () => {
    // Act
    const resultado = cnpj.safeParse('00000000000000')

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('CA-2 · recusa CNPJ com tamanho errado', () => {
    // Act
    const resultado = cnpj.safeParse('1122233300018')

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('cadastroDeDoador', () => {
  it('aceita o cadastro completo', () => {
    // Act
    const resultado = cadastroDeDoador.safeParse(cadastroValido)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-10 · recusa senha com menos de 10 caracteres', () => {
    // Act
    const resultado = cadastroDeDoador.safeParse({ ...cadastroValido, senha: '123456789' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe(
      'A senha precisa ter pelo menos 10 caracteres.',
    )
  })

  it('CA-10 · recusa e-mail em formato inválido', () => {
    // Act
    const resultado = cadastroDeDoador.safeParse({ ...cadastroValido, email: 'contato@' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Informe um e-mail válido.')
  })

  it('CA-10 · recusa responsável vazio', () => {
    // Act
    const resultado = cadastroDeDoador.safeParse({ ...cadastroValido, responsavel: '  ' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Campo obrigatório.')
  })

  it('CA-9 · recusa o cadastro sem o aceite dos termos', () => {
    // Act
    const resultado = cadastroDeDoador.safeParse({ ...cadastroValido, aceiteDosTermos: false })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('respostaDaConsultaDoCnpj', () => {
  it('CA-1 · aceita o CNPJ ativo com razão social e endereço', () => {
    // Act
    const resultado = respostaDaConsultaDoCnpj.safeParse({
      resultado: 'ativo',
      razaoSocial: 'Padaria Exemplo Ltda',
      endereco: 'Rua Exemplo, 100 · Centro · Fortaleza/CE · 60000-000',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-4 · aceita o CNPJ inativo com a situação da Receita', () => {
    // Act
    const resultado = respostaDaConsultaDoCnpj.safeParse({
      resultado: 'inativo',
      situacao: 'BAIXADA',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa resultado fora da lista', () => {
    // Act
    const resultado = respostaDaConsultaDoCnpj.safeParse({ resultado: 'talvez' })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('limites do cadastro (#275)', () => {
  it.each([
    ['responsavel', 120],
    ['email', 254],
    ['senha', 256],
    ['razaoSocial', 200],
    ['endereco', 300],
  ] as const)('recusa %s acima de %i caracteres com "Use até N caracteres."', (campo, maximo) => {
    // Arrange
    const valor =
      campo === 'email' ? `${'a'.repeat(maximo - 11)}@exemplo.com` : 'a'.repeat(maximo + 1)

    // Act
    const resultado = cadastroDeDoador.safeParse({ ...cadastroValido, [campo]: valor })

    // Assert
    expect(resultado.error?.issues.map((problema) => problema.message)).toContain(
      `Use até ${maximo} caracteres.`,
    )
  })

  it.each([
    ['responsavel', 120],
    ['email', 254],
    ['senha', 256],
    ['razaoSocial', 200],
    ['endereco', 300],
  ] as const)('aceita %s com exatamente %i caracteres', (campo, maximo) => {
    // Arrange
    const valor = campo === 'email' ? `${'a'.repeat(maximo - 12)}@exemplo.com` : 'a'.repeat(maximo)

    // Act
    const resultado = cadastroDeDoador.safeParse({ ...cadastroValido, [campo]: valor })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa o CNPJ acima de 18 caracteres', () => {
    // Act
    const resultado = cnpj.safeParse(`11.222.333/0001-81${' '.repeat(1000)}`)

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('CNPJ inválido. Confira os números.')
  })
})
