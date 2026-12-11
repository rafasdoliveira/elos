import type { PropostaNaLista } from '@elos/contratos'

import { emAndamento, pendentesPorPrazo } from './formato'

function proposta(dados: Partial<PropostaNaLista>): PropostaNaLista {
  return {
    id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
    produto: 'Pão francês',
    categoria: 'alimentos',
    situacao: 'pendente',
    prazo: '2026-12-12T20:00:00.000Z',
    ...dados,
  }
}

describe('pendentesPorPrazo', () => {
  it('põe a entrega mais cara antes e as pendentes na ordem do prazo, sem as respondidas', () => {
    // Arrange
    const longe = proposta({ produto: 'Longe', prazo: '2026-12-14T20:00:00.000Z' })
    const perto = proposta({ produto: 'Perto' })
    const valor = proposta({ produto: 'Valor', situacao: 'aceita', aguardaValor: true })
    const aceita = proposta({ produto: 'Aceita', situacao: 'aceita' })

    // Act
    const pendentes = pendentesPorPrazo([longe, aceita, perto, valor])

    // Assert
    expect(pendentes.map(({ produto }) => produto)).toEqual(['Valor', 'Perto', 'Longe'])
  })
})

describe('emAndamento', () => {
  it.each([
    [{ situacao: 'aceita' }, true],
    [{ situacao: 'aceita', aguardaValor: true }, false],
    [{ situacao: 'aceita', retiradaEm: '2026-12-11T12:00:00.000Z' }, false],
    [{ situacao: 'aceita', entregueEm: '2026-12-11T12:00:00.000Z' }, false],
    [{ situacao: 'pendente' }, false],
  ] as const)('%j responde %s', (dados, esperado) => {
    // Act
    const resposta = emAndamento(proposta(dados))

    // Assert
    expect(resposta).toBe(esperado)
  })
})
