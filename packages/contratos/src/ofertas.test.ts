import { describe, expect, it } from 'vitest'

import {
  corpoDaRetirada,
  hojeEmFortaleza,
  modoDaEntrega,
  novaOferta,
  ofertasDoDoador,
  respostaDaOferta,
  validadeAntesDeAmanha,
  type ItemDaOferta,
} from './ofertas.js'

function item(dados: Partial<ItemDaOferta> = {}): ItemDaOferta {
  return {
    quantidade: 1,
    pesoDaUnidade: 1,
    comprimento: 10,
    largura: 10,
    altura: 10,
    fragil: false,
    refrigerado: false,
    ...dados,
  }
}

const OFERTA = {
  produto: 'Pão francês',
  categoria: 'alimentos',
  validade: '2026-12-09',
  itens: [item({ quantidade: 10, pesoDaUnidade: 0.5, comprimento: 30, largura: 20 })],
  // Vai de moto: o telefone para a coleta é obrigatório desde a SPEC-019 (CA-12)
  telefoneParaColeta: '(85) 90000-0001',
}

function mensagens(entrada: unknown): string[] {
  return novaOferta.safeParse(entrada).error?.issues.map((problema) => problema.message) ?? []
}

describe('modoDaEntrega', () => {
  it('CA-4 · vai de moto com até 20 kg e 60 litros, sem item refrigerado', () => {
    // Act
    const modo = modoDaEntrega([
      item({ quantidade: 10, pesoDaUnidade: 0.5, comprimento: 30, largura: 20 }),
    ])

    // Assert
    expect(modo).toBe('moto')
  })

  it('CA-5 · vai de carro com o peso acima de 20 kg', () => {
    // Act
    const modo = modoDaEntrega([item({ quantidade: 21 })])

    // Assert
    expect(modo).toBe('carro')
  })

  it('CA-5 · vai de carro com o volume acima de 60 litros', () => {
    // Act
    const modo = modoDaEntrega([item({ quantidade: 61, pesoDaUnidade: 0.1 })])

    // Assert
    expect(modo).toBe('carro')
  })

  it('CA-6 · fica só retirada com o peso acima de 150 kg', () => {
    // Act
    const modo = modoDaEntrega([item({ quantidade: 151 })])

    // Assert
    expect(modo).toBe('retirada')
  })

  it('CA-6 · fica só retirada com o volume acima de 500 litros, somando os itens', () => {
    // Act
    const modo = modoDaEntrega([
      item({ quantidade: 300, pesoDaUnidade: 0.1 }),
      item({ quantidade: 201, pesoDaUnidade: 0.1 }),
    ])

    // Assert
    expect(modo).toBe('retirada')
  })

  it('CA-7 · fica só retirada com um item refrigerado, mesmo leve', () => {
    // Act
    const modo = modoDaEntrega([item(), item({ refrigerado: true, pesoDaUnidade: 0.1 })])

    // Assert
    expect(modo).toBe('retirada')
  })

  it('CA-9 · vai de moto com exatamente 20 kg e 60 litros', () => {
    // Act
    const modo = modoDaEntrega([item({ quantidade: 40, pesoDaUnidade: 0.5, comprimento: 15 })])

    // Assert
    expect(modo).toBe('moto')
  })

  it('CA-9 · vai de carro com exatamente 150 kg e 500 litros', () => {
    // Act
    const modo = modoDaEntrega([item({ quantidade: 500, pesoDaUnidade: 0.3 })])

    // Assert
    expect(modo).toBe('carro')
  })
})

describe('validadeAntesDeAmanha', () => {
  it('CA-10 · recusa a validade de ontem em Fortaleza', () => {
    // Arrange
    const agora = new Date('2026-12-09T02:00:00Z') // 08/12, 23:00 em Fortaleza

    // Act
    const recusada = validadeAntesDeAmanha('2026-12-07', agora)

    // Assert
    expect(recusada).toBe(true)
  })

  it('CA-10 · recusa a validade de hoje em Fortaleza, mesmo já sendo amanhã em UTC', () => {
    // Arrange
    const agora = new Date('2026-12-09T02:00:00Z') // 08/12, 23:00 em Fortaleza

    // Act
    const recusada = validadeAntesDeAmanha('2026-12-08', agora)

    // Assert
    expect(recusada).toBe(true)
  })

  it('CA-11 · aceita a validade de amanhã em Fortaleza', () => {
    // Arrange
    const agora = new Date('2026-12-09T02:00:00Z') // 08/12, 23:00 em Fortaleza

    // Act
    const recusada = validadeAntesDeAmanha('2026-12-09', agora)

    // Assert
    expect(recusada).toBe(false)
  })

  it('CA-10 · hoje em Fortaleza é o dia de lá, não o de UTC', () => {
    // Act
    const hoje = hojeEmFortaleza(new Date('2026-12-09T02:00:00Z'))

    // Assert
    expect(hoje).toBe('2026-12-08')
  })
})

describe('novaOferta', () => {
  it('CA-1 · aceita a oferta com um item e sem condições', () => {
    // Act
    const resultado = novaOferta.safeParse(OFERTA)

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-3 · recusa a oferta sem itens', () => {
    // Act
    const resultado = novaOferta.safeParse({ ...OFERTA, itens: [] })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('CA-3 · recusa a oferta com mais de 20 itens', () => {
    // Act
    const resultado = novaOferta.safeParse({
      ...OFERTA,
      itens: Array.from({ length: 21 }, () => item()),
    })

    // Assert
    expect(resultado.success).toBe(false)
  })

  it('CA-3 · aceita a oferta com 20 itens', () => {
    // Act
    const resultado = novaOferta.safeParse({
      ...OFERTA,
      itens: Array.from({ length: 20 }, () => item()),
    })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-8 · descarta o modo enviado, que a api calcula', () => {
    // Act
    const resultado = novaOferta.safeParse({ ...OFERTA, modo: 'carro' })

    // Assert
    expect(resultado.data).not.toHaveProperty('modo')
  })

  it('CA-13 · aceita a categoria medicamentos no formato, para a api recusá-la com o motivo', () => {
    // Act
    const resultado = novaOferta.safeParse({ ...OFERTA, categoria: 'medicamentos' })

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-15 · recusa o produto só com espaços e a validade vazia, com "Campo obrigatório."', () => {
    // Act
    const resultado = mensagens({ ...OFERTA, produto: '  ', validade: '' })

    // Assert
    expect(resultado).toEqual(['Campo obrigatório.', 'Campo obrigatório.'])
  })

  it('CA-15 · recusa a oferta sem categoria, com "Campo obrigatório."', () => {
    // Act
    const resultado = mensagens({ ...OFERTA, categoria: undefined })

    // Assert
    expect(resultado).toEqual(['Campo obrigatório.'])
  })

  it('CA-15 · recusa o item sem quantidade, peso ou dimensão, com "Campo obrigatório."', () => {
    // Act
    const resultado = mensagens({
      ...OFERTA,
      itens: [item({ quantidade: Number.NaN, pesoDaUnidade: undefined, altura: undefined })],
    })

    // Assert
    expect(resultado).toEqual(['Campo obrigatório.', 'Campo obrigatório.', 'Campo obrigatório.'])
  })

  it('CA-16 · recusa quantidade, peso e dimensão zero ou negativos', () => {
    // Act
    const resultado = mensagens({
      ...OFERTA,
      itens: [item({ quantidade: 0, pesoDaUnidade: -1, comprimento: 0 })],
    })

    // Assert
    expect(resultado).toEqual([
      'Informe um valor maior que zero.',
      'Informe um valor maior que zero.',
      'Informe um valor maior que zero.',
    ])
  })

  it('CA-16 · recusa o produto com mais de 120 caracteres', () => {
    // Act
    const resultado = mensagens({ ...OFERTA, produto: 'a'.repeat(121) })

    // Assert
    expect(resultado).toEqual(['Use até 120 caracteres.'])
  })

  it('CA-16 · recusa as condições com mais de 500 caracteres', () => {
    // Act
    const resultado = mensagens({ ...OFERTA, condicoes: 'a'.repeat(501) })

    // Assert
    expect(resultado).toEqual(['Use até 500 caracteres.'])
  })

  it('CA-16 · aceita o produto com 120 caracteres e as condições com 500', () => {
    // Act
    const resultado = novaOferta.safeParse({
      ...OFERTA,
      produto: 'a'.repeat(120),
      condicoes: 'a'.repeat(500),
    })

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('respostaDaOferta', () => {
  it('CA-19 · aceita só o id opaco e o modo', () => {
    // Act
    const resultado = respostaDaOferta.safeParse({
      id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
      modo: 'moto',
      razaoSocial: 'Padaria Exemplo LTDA',
    })

    // Assert
    expect(resultado.data).toEqual({ id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f', modo: 'moto' })
  })
})

describe('ofertasDoDoador', () => {
  const OFERTA_DO_DOADOR = {
    id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
    produto: 'Pão francês',
    categoria: 'alimentos',
    validade: '2026-12-09',
    itens: 1,
    modo: 'moto',
    situacao: 'disponivel',
  }

  it('CA-5 · aceita a oferta com id, produto, categoria, validade, itens, modo e situação', () => {
    // Act
    const resultado = ofertasDoDoador.safeParse([OFERTA_DO_DOADOR])

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-5 · descarta dados do doador e as condições', () => {
    // Act
    const resultado = ofertasDoDoador.safeParse([
      { ...OFERTA_DO_DOADOR, condicoes: 'Retirar até as 18h', razaoSocial: 'PADARIA EXEMPLO LTDA' },
    ])

    // Assert
    expect(resultado.data).toEqual([OFERTA_DO_DOADOR])
  })

  it('CA-6 · aceita a situação cancelada', () => {
    // Act
    const resultado = ofertasDoDoador.safeParse([{ ...OFERTA_DO_DOADOR, situacao: 'cancelada' }])

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-11 · aceita a situação expirada', () => {
    // Act
    const resultado = ofertasDoDoador.safeParse([{ ...OFERTA_DO_DOADOR, situacao: 'expirada' }])

    // Assert
    expect(resultado.success).toBe(true)
  })

  it('CA-16 (SPEC-010) · aceita a situação em-proposta', () => {
    // Act
    const resultado = ofertasDoDoador.safeParse([{ ...OFERTA_DO_DOADOR, situacao: 'em-proposta' }])

    // Assert
    expect(resultado.success).toBe(true)
  })
})

describe('retirada (SPEC-012)', () => {
  it('CA-6 · aceita o código em minúsculas e com espaços nas pontas', () => {
    // Act
    const resultado = corpoDaRetirada.parse({ codigo: '  k7m2qx ' })

    // Assert
    expect(resultado).toEqual({ codigo: 'K7M2QX' })
  })

  it.each([[''], ['K7M2Q'], ['K7M2QXA']])('CA-8 · recusa "%s"', (codigo) => {
    // Act
    const resultado = corpoDaRetirada.safeParse({ codigo })

    // Assert
    expect(resultado.error?.issues[0]?.message).toBe('Informe o código de 6 caracteres.')
  })
})

describe('telefone para a coleta (SPEC-019)', () => {
  it('CA-12 · a oferta de moto sem telefone é recusada com "Informe um telefone com DDD."', () => {
    // Act
    const problemas = mensagens({ ...OFERTA, telefoneParaColeta: undefined })

    // Assert
    expect(problemas).toEqual(['Informe um telefone com DDD.'])
  })

  it.each([
    ['9 dígitos', '85 9000-001'],
    ['os 14 dígitos de um CNPJ', '11.222.333/0001-81'],
  ])('CA-12 · o telefone com %s é recusado', (_, telefone) => {
    // Act
    const problemas = mensagens({ ...OFERTA, telefoneParaColeta: telefone })

    // Assert
    expect(problemas).toEqual(['Informe um telefone com DDD.'])
  })

  it('CA-12 · a oferta só de retirada não pede telefone', () => {
    // Act
    const problemas = mensagens({
      ...OFERTA,
      itens: [item({ refrigerado: true })],
      telefoneParaColeta: undefined,
    })

    // Assert
    expect(problemas).toEqual([])
  })
})
