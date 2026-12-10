import { cnpjValido } from '@elos/contratos'

import { cnpjFicticio, conferirAmbiente } from './protecao.js'

describe('conferirAmbiente', () => {
  it('recusa produção, mesmo com a senha', () => {
    // Act
    const executar = () =>
      conferirAmbiente({ AMBIENTE: 'producao', SENHA_DA_DEMONSTRACAO: 'senha-bem-longa' })

    // Assert
    expect(executar).toThrow('Os dados de demonstração não rodam em produção.')
  })

  it.each([undefined, '', 'curta'])('recusa a senha %s', (senha) => {
    // Act
    const executar = () =>
      conferirAmbiente({ AMBIENTE: 'homologacao', SENHA_DA_DEMONSTRACAO: senha })

    // Assert
    expect(executar).toThrow('SENHA_DA_DEMONSTRACAO')
  })

  it('devolve a senha fora de produção', () => {
    // Act
    const resultado = conferirAmbiente({
      AMBIENTE: 'homologacao',
      SENHA_DA_DEMONSTRACAO: 'senha-bem-longa',
    })

    // Assert
    expect(resultado).toEqual({ senha: 'senha-bem-longa' })
  })
})

describe('cnpjFicticio', () => {
  it('gera CNPJs válidos e diferentes na faixa 99', () => {
    // Act
    const cnpjs = Array.from({ length: 20 }, (_, i) => cnpjFicticio(i + 1))

    // Assert
    expect(cnpjs.every((c) => cnpjValido(c) && c.startsWith('99'))).toBe(true)
    expect(new Set(cnpjs).size).toBe(20)
  })
})
