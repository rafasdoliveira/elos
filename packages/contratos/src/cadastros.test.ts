import { describe, expect, it } from 'vitest'

import { detalheDoCadastro, filaDeCadastros, recusaDeCadastro } from './cadastros.js'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

describe('recusaDeCadastro', () => {
  it('CA-10 · aceita o motivo e tira os espaços das pontas', () => {
    // Act
    const resultado = recusaDeCadastro.safeParse({ motivo: '  CNPJ de outro ramo  ' })

    // Assert
    expect(resultado.data).toEqual({ motivo: 'CNPJ de outro ramo' })
  })

  it('CA-11 · recusa o motivo só com espaços', () => {
    // Act
    const resultado = recusaDeCadastro.safeParse({ motivo: '   ' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Informe o motivo da recusa.')
  })

  it('CA-11 · recusa o motivo com mais de 500 caracteres', () => {
    // Act
    const resultado = recusaDeCadastro.safeParse({ motivo: 'a'.repeat(501) })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('O motivo pode ter até 500 caracteres.')
  })

  it('CA-11 · aceita o motivo com exatamente 500 caracteres', () => {
    // Act
    const resultado = recusaDeCadastro.safeParse({ motivo: 'a'.repeat(500) })

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('filaDeCadastros', () => {
  it('CA-1 · aceita a fila com um cadastro de consulta feita e outro pendente', () => {
    // Act
    const resultado = filaDeCadastros.safeParse([
      {
        id: ID,
        razaoSocial: 'Padaria Exemplo LTDA',
        cnpj: '11222333000181',
        enviadoEm: '2026-12-08T12:00:00.000Z',
        consulta: 'feita',
        tipo: 'doador',
        frente: null,
      },
      {
        id: ID,
        razaoSocial: 'Mercado Exemplo LTDA',
        cnpj: '12ABC34501DE35',
        enviadoEm: '2026-12-08T13:00:00.000Z',
        consulta: 'pendente',
        tipo: 'doador',
        frente: null,
      },
    ])

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('detalheDoCadastro', () => {
  it('CA-9 · aceita o cadastro com a consulta pendente e a próxima tentativa', () => {
    // Act
    const resultado = detalheDoCadastro.safeParse({
      id: ID,
      razaoSocial: 'Padaria Exemplo LTDA',
      cnpj: '11222333000181',
      endereco: 'Rua Exemplo, 100, Centro, Fortaleza/CE',
      cep: null,
      responsavel: 'Maria Exemplo',
      email: 'contato@padaria-exemplo.com.br',
      consulta: 'pendente',
      situacaoCadastral: null,
      codigoNaturezaJuridica: null,
      consultadoEm: null,
      proximaTentativa: '2026-12-08T12:30:00.000Z',
      enviadoEm: '2026-12-08T12:00:00.000Z',
      tipo: 'doador',
      frente: null,
      responsavelTecnico: null,
      registroNoConselho: null,
    })

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('cadastros de instituição (SPEC-005)', () => {
  const instituicao = {
    id: ID,
    razaoSocial: 'Associação Exemplo',
    cnpj: '11222333000181',
    enviadoEm: '2026-12-08T12:00:00.000Z',
    consulta: 'feita',
    tipo: 'instituicao',
    frente: 'saude',
  }

  it('CA-1 · a linha da fila exige o tipo do cadastro', () => {
    // Act
    const resultado = filaDeCadastros.safeParse([{ ...instituicao, tipo: undefined }])

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('CA-2 · a linha da fila aceita a frente da instituição', () => {
    // Act
    const resultado = filaDeCadastros.safeParse([{ ...instituicao, frente: 'assistencia-social' }])

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-5 · o detalhe aceita o responsável técnico e o registro no conselho', () => {
    // Act
    const resultado = detalheDoCadastro.safeParse({
      ...instituicao,
      endereco: 'Rua Exemplo, 200, Centro, Fortaleza/CE',
      cep: '60000000',
      responsavel: 'Maria Exemplo',
      email: 'contato@ong-exemplo.org.br',
      situacaoCadastral: 'ATIVA',
      codigoNaturezaJuridica: '3999',
      consultadoEm: '2026-12-08T12:00:01.000Z',
      proximaTentativa: null,
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })
})
