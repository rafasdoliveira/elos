import { describe, expect, it } from 'vitest'

import { filtroDeOfertasDaAuditoria, ofertaNaAuditoria } from './administracao.js'

const OFERTA = {
  id: '0f1e2d3c-4b5a-4968-8776-655443322110',
  doador: { razaoSocial: 'Padaria Exemplo LTDA', cnpj: '11222333000181' },
  produto: 'Pão francês',
  categoria: 'alimentos',
  situacao: 'disponivel',
  validade: '2026-12-20',
  criadaEm: '2026-12-11T12:00:00.000Z',
}

describe('contratos da auditoria do admin (SPEC-032)', () => {
  it('aceita uma oferta com os campos da lista', () => {
    // Act
    const resultado = ofertaNaAuditoria.safeParse(OFERTA)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('recusa uma situação de oferta fora do enum', () => {
    // Act
    const resultado = ofertaNaAuditoria.safeParse({ ...OFERTA, situacao: 'perdida' })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('aceita o filtro vazio, que devolve tudo', () => {
    // Act
    const resultado = filtroDeOfertasDaAuditoria.safeParse({})

    // Assert
    expect(resultado.success).toBe(true)
  })
})
