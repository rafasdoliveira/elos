import { describe, expect, it } from 'vitest'

import {
  aceiteDaProposta,
  cotacaoDaProposta,
  mensagemDoAceite,
  pedidoDeEntregaDaProposta,
  propostaDaInstituicao,
  propostasDaInstituicao,
} from './conexoes.js'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

const NA_LISTA = {
  id: ID,
  produto: 'Pão francês',
  categoria: 'alimentos',
  situacao: 'pendente',
  prazo: '2026-12-09T20:00:00.000Z',
}

const DETALHE = {
  ...NA_LISTA,
  itens: 1,
  validade: '2026-12-10',
  distancia: 'Muito perto',
  necessidade: { descricao: 'Arroz', falta: 60, unidade: 'pacotes' },
  pontuacao: 97,
  componentes: [
    { nome: 'Prioridade', nota: 100, frase: 'Prioridade alta da necessidade' },
    { nome: 'Urgência', nota: 86, frase: 'A validade vence amanhã' },
    { nome: 'Proximidade', nota: 100, frase: 'Muito perto' },
    {
      nome: 'Equidade',
      nota: 100,
      frase: 'Nenhuma doação recebida ainda; 0 doações aceitas nos últimos 30 dias',
    },
  ],
}

describe('propostas da instituição', () => {
  it('CA-1 · aceita a lista com a situação e o prazo', () => {
    // Act
    const resultado = propostasDaInstituicao.safeParse([NA_LISTA])

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-4 · aceita o detalhe com a necessidade, a distância e a pontuação explicada', () => {
    // Act
    const resultado = propostaDaInstituicao.safeParse(DETALHE)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-6 · descarta qualquer dado do doador que viesse na resposta', () => {
    // Act
    const resultado = propostaDaInstituicao.parse({
      ...DETALHE,
      razaoSocial: 'PADARIA EXEMPLO LTDA',
      cep: '60110-200',
    })

    // Assert
    expect(resultado).not.toHaveProperty('razaoSocial')
    expect(resultado).not.toHaveProperty('cep')
  })
})

describe('aceite da proposta', () => {
  it.each([[''], [0], [-1], [61], [1.5]])('CA-9 · recusa %s quando faltam 60', (atendido) => {
    // Act
    const resultado = aceiteDaProposta(60).safeParse({ atendido })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Informe um número de 1 a 60.')
  })

  it('CA-9 · aceita de 1 até o que falta', () => {
    // Act
    const resultado = aceiteDaProposta(60).safeParse({ atendido: 60 })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-9 · a mensagem diz quanto falta', () => {
    // Act
    const mensagem = mensagemDoAceite(40)

    // Assert
    expect(mensagem).toBe('Informe um número de 1 a 40.')
  })
})

describe('entrega ou retirada (SPEC-019)', () => {
  it('CA-7 · o pedido da entrega recusa telefone sem DDD', () => {
    // Act
    const lido = pedidoDeEntregaDaProposta.safeParse({
      cotacao: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
      telefone: '9000-0001',
    })

    // Assert
    expect(lido.error?.issues.map((problema) => problema.message)).toEqual([
      'Informe um telefone com DDD.',
    ])
  })

  it('CA-6 · o pedido da entrega aceita telefone com DDD, parênteses e hífen', () => {
    // Act
    const lido = pedidoDeEntregaDaProposta.safeParse({
      cotacao: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
      telefone: '(85) 90000-0002',
    })

    // Assert
    expect(lido.success).toBe(true)
  })

  it('CA-3 · a cotação indisponível traz só o motivo', () => {
    // Act
    const lido = cotacaoDaProposta.safeParse({ disponivel: false, motivo: 'dados' })

    // Assert
    expect(lido.success).toBe(true)
  })
})
