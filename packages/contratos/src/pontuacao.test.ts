import { describe, expect, it } from 'vitest'

import {
  VALORES_INICIAIS_DA_PONTUACAO,
  edicaoDaPontuacao,
  historicoDaPontuacao,
} from './pontuacao.js'

const VALIDA = { ...VALORES_INICIAIS_DA_PONTUACAO, versao: null }

function mensagens(dados: unknown): string[] {
  return edicaoDaPontuacao.safeParse(dados).error?.issues.map((issue) => issue.message) ?? []
}

describe('edicaoDaPontuacao', () => {
  it('CA-1 · os valores iniciais são os da SPEC-010', () => {
    // Act
    const resultado = edicaoDaPontuacao.parse(VALIDA)

    // Assert
    expect(resultado).toEqual({
      pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
      prazoPereciveisHoras: 2,
      prazoDemaisHoras: 24,
      digitosDoCep: 2,
      versao: null,
    })
  })

  it('CA-2 · aceita os números vindos do formulário como texto', () => {
    // Act
    const resultado = edicaoDaPontuacao.parse({
      ...VALIDA,
      pesos: { prioridade: '40', urgencia: '20', proximidade: '20', equidade: '20' },
    })

    // Assert
    expect(resultado.pesos).toEqual({ prioridade: 40, urgencia: 20, proximidade: 20, equidade: 20 })
  })

  it('CA-3 · recusa os pesos que não somam 100, dizendo a soma', () => {
    // Act
    const resultado = mensagens({
      ...VALIDA,
      pesos: { prioridade: 30, urgencia: 25, proximidade: 15, equidade: 25 },
    })

    // Assert
    expect(resultado).toEqual(['Os pesos precisam somar 100 (hoje: 95).'])
  })

  it.each(['', -1, 10.5, 101, 'abc', '10.5', '1e1', '0x1e'])('CA-4 · recusa o peso %j', (peso) => {
    // Act
    const resultado = mensagens({ ...VALIDA, pesos: { ...VALIDA.pesos, prioridade: peso } })

    // Assert
    expect(resultado).toEqual(['Informe um número inteiro de 0 a 100.'])
  })

  it.each([
    ['prazoPereciveisHoras', 1, 'Use de 2 a 24 horas.'],
    ['prazoPereciveisHoras', 25, 'Use de 2 a 24 horas.'],
    ['prazoDemaisHoras', 23, 'Use de 24 a 72 horas.'],
    ['prazoDemaisHoras', 73, 'Use de 24 a 72 horas.'],
  ])('CA-5 · recusa %s = %i com "%s"', (campo, valor, mensagem) => {
    // Act
    const resultado = mensagens({ ...VALIDA, [campo]: valor })

    // Assert
    expect(resultado).toEqual([mensagem])
  })

  it.each([1, 6])('CA-6 · recusa %i dígitos do CEP', (digitos) => {
    // Act
    const resultado = mensagens({ ...VALIDA, digitosDoCep: digitos })

    // Assert
    expect(resultado).toEqual(['Use de 2 a 5 dígitos.'])
  })
})

describe('historicoDaPontuacao', () => {
  it('CA-11 · traz a hora, o e-mail e os campos mudados', () => {
    // Act
    const resultado = historicoDaPontuacao.safeParse([
      {
        id: '0f1e2d3c-4b5a-4968-8776-655443322110',
        em: '2026-12-09T18:05:00.000Z',
        email: 'admin@exemplo.org',
        campos: [{ campo: 'prioridade', de: 30, para: 40 }],
      },
    ])

    // Assert
    expect(resultado.success).toBe(true)
  })
})
