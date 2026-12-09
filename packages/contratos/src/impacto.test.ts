import { describe, expect, it } from 'vitest'

import {
  arredondarKg,
  impactoDaInstituicao,
  impactoDaPlataforma,
  impactoDoDoador,
} from './impacto.js'

describe('impacto (SPEC-014, SPEC-015 e SPEC-016)', () => {
  it('CA-9 (SPEC-014) · 10 × 0,5 + 4 × 2,25 dá 14,0 kg', () => {
    // Act
    const kg = arredondarKg(10 * 0.5 + 4 * 2.25)

    // Assert
    expect(kg).toBe(14)
  })

  it('CA-9 (SPEC-014) · arredonda para uma casa decimal', () => {
    // Act
    const kg = arredondarKg(0.1 + 0.2 + 120.23)

    // Assert
    expect(kg).toBe(120.5)
  })

  it('CA-10 (SPEC-014) · o período em formação não leva número nenhum', () => {
    // Act
    const resultado = impactoDaPlataforma.parse({
      mes: { emFormacao: true, doacoes: 3 },
      total: { emFormacao: true },
      atualizadoEm: '2026-12-09T18:00:00.000Z',
    })

    // Assert
    expect(resultado.mes).toEqual({ emFormacao: true })
  })

  it('CA-6 (SPEC-015) · descarta qualquer campo além das doações e dos kg', () => {
    // Act
    const resultado = impactoDoDoador.parse({
      mes: { doacoes: 1, categorias: [], instituicoes: 1 },
      total: { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 5, instituicaoId: 'x' }] },
    })

    // Assert
    expect(resultado).toEqual({
      mes: { doacoes: 1, categorias: [] },
      total: { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 5 }] },
    })
  })

  it('CA-6 (SPEC-016) · descarta qualquer campo além das doações e dos kg', () => {
    // Act
    const resultado = impactoDaInstituicao.parse({
      mes: { doacoes: 1, categorias: [], doadores: 1 },
      total: { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 5, doadorId: 'x' }] },
    })

    // Assert
    expect(resultado).toEqual({
      mes: { doacoes: 1, categorias: [] },
      total: { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 5 }] },
    })
  })
})
