import { describe, expect, it } from 'vitest'

import { mensagemDaConversa, novaMensagem, temContato } from './mensagens.js'

const BLOQUEADA =
  'Mensagem não enviada: não compartilhe telefone, e-mail, CNPJ ou links. Combine só o dia e o horário.'

describe('temContato (SPEC-013)', () => {
  it.each([
    ['me liga no (85) 99876-5432'],
    ['9 9876 5432'],
    ['contato@padaria.com.br'],
    ['meu e-mail: joao.silva@empresa.org'],
    ['x a@b.com y'],
    ['12.345.678/0001-90'],
    ['12345678000190'],
    ['https://exemplo.com'],
    ['http://exemplo'],
    ['www.exemplo'],
    ['padaria.com.br'],
  ])('CA-7 e CA-8 · bloqueia "%s"', (texto) => {
    // Act
    const bloqueado = temContato(texto)

    // Assert
    expect(bloqueado).toBe(true)
  })

  it.each([
    ['amanhã às 14h30'],
    ['dia 12/12 entre 9 e 10'],
    ['Posso buscar amanhã às 14h30?'],
    ['ok.combinado, até lá'],
    ['combinado@sexta.'],
    ['a.'.repeat(250)],
  ])('CA-10 · deixa passar "%s"', (texto) => {
    // Act
    const bloqueado = temContato(texto)

    // Assert
    expect(bloqueado).toBe(false)
  })
})

describe('novaMensagem (SPEC-013)', () => {
  it('CA-7 · o texto com telefone leva a mensagem de bloqueio', () => {
    // Act
    const resultado = novaMensagem.safeParse({ texto: 'me liga no (85) 99876-5432' })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe(BLOQUEADA)
  })

  it.each([[''], ['   '], ['a'.repeat(501)]])('CA-11 · recusa texto vazio ou longo', (texto) => {
    // Act
    const resultado = novaMensagem.safeParse({ texto })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Escreva a mensagem, com até 500 caracteres.')
  })

  it('CA-11 · aceita 500 caracteres, sem os espaços das pontas', () => {
    // Act
    const resultado = novaMensagem.parse({ texto: ` ${'a'.repeat(500)} ` })

    // Assert
    expect(resultado.texto).toHaveLength(500)
  })
})

describe('mensagemDaConversa (SPEC-013)', () => {
  it('CA-6 · descarta qualquer campo além do id, do autor, do texto, da data e das marcas da denúncia', () => {
    // Act
    const resultado = mensagemDaConversa.parse({
      id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
      autor: 'doador',
      texto: 'Pode ser às 15h',
      enviadaEm: '2026-12-09T18:00:00.000Z',
      denunciada: false,
      removida: false,
      contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
    })

    // Assert
    expect(Object.keys(resultado).sort()).toEqual([
      'autor',
      'denunciada',
      'enviadaEm',
      'id',
      'removida',
      'texto',
    ])
  })
})
