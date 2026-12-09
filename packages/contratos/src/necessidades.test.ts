import { describe, expect, it } from 'vitest'

import {
  CATEGORIAS_POR_FRENTE,
  categoriaAceitaPelaFrente,
  dataLimitePassou,
  filtroDeNecessidades,
  mensagemDeQuantidadeAbaixoDoAtendido,
  necessidadeDaInstituicao,
  novaNecessidade,
} from './necessidades.js'

const VALIDA = {
  descricao: 'Arroz',
  categoria: 'alimentos',
  quantidade: 60,
  unidade: 'pacotes',
  prioridade: 'alta',
}

function mensagemDe(dados: Record<string, unknown>): string | undefined {
  return novaNecessidade.safeParse({ ...VALIDA, ...dados }).error?.issues[0]?.message
}

describe('novaNecessidade', () => {
  it('CA-1 · aceita a necessidade completa', () => {
    // Act
    const resultado = novaNecessidade.safeParse(VALIDA)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-5 · recusa "O que precisamos" vazio', () => {
    // Act
    const mensagem = mensagemDe({ descricao: '   ' })

    // Assert
    expect(mensagem).toBe('Campo obrigatório.')
  })

  it('CA-5 · recusa a quantidade vazia', () => {
    // Act
    const mensagem = mensagemDe({ quantidade: undefined })

    // Assert
    expect(mensagem).toBe('Campo obrigatório.')
  })

  it.each([0, -5])('CA-5 · recusa a quantidade %d', (quantidade) => {
    // Act
    const mensagem = mensagemDe({ quantidade })

    // Assert
    expect(mensagem).toBe('Informe uma quantidade maior que zero.')
  })

  it.each(['categoria', 'unidade', 'prioridade'])('CA-5 · recusa sem %s', (campo) => {
    // Act
    const mensagem = mensagemDe({ [campo]: undefined })

    // Assert
    expect(mensagem).toBe('Campo obrigatório.')
  })

  it('CA-6 · recusa "O que precisamos" acima de 120 caracteres', () => {
    // Act
    const mensagem = mensagemDe({ descricao: 'a'.repeat(121) })

    // Assert
    expect(mensagem).toBe('Use até 120 caracteres.')
  })

  it('CA-6 · recusa a quantidade acima de 100000', () => {
    // Act
    const mensagem = mensagemDe({ quantidade: 100001 })

    // Assert
    expect(mensagem).toBe('Informe uma quantidade até 100000.')
  })

  it('CA-7 · aceita sem a data-limite', () => {
    // Act
    const resultado = novaNecessidade.safeParse(VALIDA)

    // Assert
    expect(resultado.data?.dataLimite).toBeUndefined()
  })
})

describe('categorias por frente', () => {
  it('CA-2 · alimentação aceita só alimentos e outros', () => {
    // Assert
    expect(CATEGORIAS_POR_FRENTE.alimentacao).toEqual(['alimentos', 'outros'])
  })

  it('CA-3 · a frente de alimentação não aceita produtos de higiene', () => {
    // Act
    const aceita = categoriaAceitaPelaFrente('higiene', 'alimentacao')

    // Assert
    expect(aceita).toBe(false)
  })

  it('CA-3 · a assistência social aceita alimentos', () => {
    // Act
    const aceita = categoriaAceitaPelaFrente('alimentos', 'assistencia-social')

    // Assert
    expect(aceita).toBe(true)
  })
})

describe('dataLimitePassou', () => {
  it('CA-8 · a data de ontem em Fortaleza já passou', () => {
    // Act
    const passou = dataLimitePassou('2026-12-09', new Date('2026-12-10T12:00:00Z'))

    // Assert
    expect(passou).toBe(true)
  })

  it('CA-8 · às 23:30 de Fortaleza, a data do dia ainda vale, mesmo já sendo o dia seguinte em UTC', () => {
    // Act
    const passou = dataLimitePassou('2026-12-10', new Date('2026-12-11T02:30:00Z'))

    // Assert
    expect(passou).toBe(false)
  })
})

describe('mensagemDeQuantidadeAbaixoDoAtendido', () => {
  it('CA-16 · diz o já atendido com a unidade', () => {
    // Act
    const mensagem = mensagemDeQuantidadeAbaixoDoAtendido(40, 'pacotes')

    // Assert
    expect(mensagem).toBe('A quantidade não pode ser menor que o já atendido (40 pacotes).')
  })
})

describe('necessidadeDaInstituicao', () => {
  it('CA-14 · aceita a necessidade encerrada pela data-limite', () => {
    // Act
    const resultado = necessidadeDaInstituicao.safeParse({
      ...VALIDA,
      id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
      atendido: 0,
      dataLimite: '2026-12-10',
      situacao: 'encerrada',
      criadaEm: '2026-12-08T12:00:00.000Z',
      encerradaEm: '2026-12-11T03:00:00.000Z',
      motivoDoEncerramento: 'data-limite',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('filtroDeNecessidades', () => {
  it('CA-11 · recusa a situação fora das quatro abas', () => {
    // Act
    const resultado = filtroDeNecessidades.safeParse('cancelada')

    // Assert
    expect(resultado.success).toBe(false)
  })
})
