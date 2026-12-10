import { describe, expect, it } from 'vitest'

import { chegadaDoDoador, entregaDoDoador } from './coletas.js'
import { eventoDaEntrega } from './entregas.js'

const OFERTA = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b'

const ENTREGA = {
  oferta: OFERTA,
  produto: 'Pão francês',
  codigo: 'ENT-K7Q2',
  situacao: 'entregador-designado',
  coletaPrevistaEm: '2026-12-10T13:10:00.000Z',
  historico: [{ situacao: 'recebido', em: '2026-12-10T13:00:00.000Z' }],
}

describe('eventoDaEntrega (SPEC-028)', () => {
  const EVENTO = {
    referencia: '1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d',
    codigo: 'ENT-K7Q2',
    situacao: 'entregador-designado',
    em: '2026-12-10T13:00:00.000Z',
  }

  it('CA-2 · aceita o aviso com a previsão da coleta', () => {
    // Act
    const resultado = eventoDaEntrega.safeParse({
      ...EVENTO,
      coletaPrevistaEm: '2026-12-10T13:10:00.000Z',
    })

    // Assert
    expect(resultado.data?.coletaPrevistaEm).toBe('2026-12-10T13:10:00.000Z')
  })

  it('CA-2 · aceita o aviso sem a previsão, como antes', () => {
    // Act
    const resultado = eventoDaEntrega.safeParse(EVENTO)

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('chegadaDoDoador (SPEC-028)', () => {
  it('CA-4 · aceita a linha da entrega com o código e a situação', () => {
    // Act
    const resultado = chegadaDoDoador.safeParse({
      oferta: OFERTA,
      produto: 'Pão francês',
      forma: 'entrega',
      codigo: 'ENT-K7Q2',
      situacao: 'recebido',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-4 · aceita a linha da retirada só com o produto e a forma', () => {
    // Act
    const resultado = chegadaDoDoador.safeParse({
      oferta: OFERTA,
      produto: 'Pão francês',
      forma: 'retirada',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it.each([
    ['o nome da instituição', { instituicao: 'Instituição Exemplo' }],
    ['o id da necessidade', { necessidade: OFERTA }],
    ['o valor da entrega', { valorEmCentavos: 1500 }],
  ])('CA-22 · recusa a linha com %s', (_campo, extra) => {
    // Act
    const resultado = chegadaDoDoador.safeParse({
      oferta: OFERTA,
      produto: 'Pão francês',
      forma: 'entrega',
      ...extra,
    })

    // Assert
    expect(resultado.success).toBe(false)
  })
})

describe('entregaDoDoador (SPEC-028)', () => {
  it('CA-7 · aceita a entrega com o código, a situação, a previsão e o histórico', () => {
    // Act
    const resultado = entregaDoDoador.safeParse(ENTREGA)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-15 · aceita a entrega devolvida, sem código nem previsão', () => {
    // Act
    const resultado = entregaDoDoador.safeParse({
      oferta: OFERTA,
      produto: 'Pão francês',
      situacao: 'sem-entregador',
      historico: [],
      fim: 'prazo',
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa o fim desconhecido', () => {
    // Act
    const resultado = entregaDoDoador.safeParse({ ...ENTREGA, fim: 'perdida' })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it.each([
    ['o endereço da instituição', { endereco: 'Av. Exemplo, 455' }],
    ['o telefone', { telefone: '(85) 90000-0002' }],
    ['o valor da entrega', { valorEmCentavos: 1500 }],
  ])('CA-22 · recusa a entrega com %s', (_campo, extra) => {
    // Act
    const resultado = entregaDoDoador.safeParse({ ...ENTREGA, ...extra })

    // Assert
    expect(resultado.success).toBe(false)
  })
})
