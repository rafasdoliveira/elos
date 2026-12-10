import {
  PESOS,
  componentesDa,
  escolher,
  notaDaEquidade,
  notaDaProximidade,
  notaDaUrgencia,
  pontuacao,
  prazoParaResponder,
  type Candidata,
} from './pontuacao.js'

const HOJE = '2026-12-10'
const DUAS_HORAS = 2 * 60 * 60 * 1000
const UM_DIA = 24 * 60 * 60 * 1000

function candidata(dados: Partial<Candidata> = {}): Candidata {
  return {
    necessidadeId: 'n1',
    instituicaoId: 'i1',
    criadaEm: new Date('2026-12-01T10:00:00Z'),
    prioridade: 'alta',
    cep: '60110-100',
    frente: 'alimentacao',
    historico: { diasSemDoacao: null, aceitasEm30Dias: 0 },
    ...dados,
  }
}

const OFERTA = { categoria: 'alimentos' as const, validade: '2026-12-11', cep: '60110-200' }

describe('Componentes da pontuação', () => {
  it('CA-4 · prioridade alta, validade amanhã, CEP igual e nenhuma doação dão 100, 86, 100 e 100', () => {
    // Act
    const componentes = componentesDa(OFERTA, candidata(), HOJE)

    // Assert
    expect(componentes).toEqual({ prioridade: 100, urgencia: 86, proximidade: 100, equidade: 100 })
  })

  it('CA-4 · os componentes do exemplo somam a pontuação 97', () => {
    // Act
    const total = pontuacao({ prioridade: 100, urgencia: 86, proximidade: 100, equidade: 100 })

    // Assert
    expect(total).toBe(97)
  })

  it('CA-4 · os pesos são 30, 25, 20 e 25', () => {
    // Assert
    expect(PESOS).toEqual({ prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 })
  })

  it.each([
    ['media', 60],
    ['baixa', 20],
  ] as const)('CA-4 · a prioridade %s vale %i', (prioridade, nota) => {
    // Act
    const componentes = componentesDa(OFERTA, candidata({ prioridade }), HOJE)

    // Assert
    expect(componentes.prioridade).toBe(nota)
  })

  it.each([
    [0, 100],
    [3, 57],
    [7, 0],
    [30, 0],
  ])('CA-4 · a validade em %i dias dá a urgência %i', (dias, nota) => {
    // Act
    const urgencia = notaDaUrgencia(dias)

    // Assert
    expect(urgencia).toBe(nota)
  })

  it.each([
    ['60110-200', 100],
    ['60111-000', 75],
    ['60100-000', 50],
    ['60200-000', 25],
    [null, 0],
  ])('CA-4 · o CEP %s, perto de 60110-100, dá a proximidade %i', (cep, nota) => {
    // Act
    const proximidade = notaDaProximidade('60110-100', cep)

    // Assert
    expect(proximidade).toBe(nota)
  })

  it('CA-5 · última doação há 15 dias e 2 aceitas em 30 dias dão a equidade 55', () => {
    // Act
    const equidade = notaDaEquidade({ diasSemDoacao: 15, aceitasEm30Dias: 2 })

    // Assert
    expect(equidade).toBe(55)
  })

  it('CA-5 · 30 dias ou mais sem doação e 5 aceitas dão a equidade 50', () => {
    // Act
    const equidade = notaDaEquidade({ diasSemDoacao: 45, aceitasEm30Dias: 5 })

    // Assert
    expect(equidade).toBe(50)
  })

  it('CA-5 · doação hoje e 7 aceitas dão a equidade 0', () => {
    // Act
    const equidade = notaDaEquidade({ diasSemDoacao: 0, aceitasEm30Dias: 7 })

    // Assert
    expect(equidade).toBe(0)
  })
})

describe('Quem concorre e quem ganha', () => {
  it('CA-2 · fica de fora a necessidade de instituição cuja frente não aceita a categoria', () => {
    // Arrange
    const saude = candidata({ frente: 'saude' })

    // Act
    const escolha = escolher(OFERTA, [saude], HOJE)

    // Assert
    expect(escolha).toBeNull()
  })

  it('CA-2 · fica de fora o CEP com menos de 2 dígitos iguais aos do doador', () => {
    // Arrange
    const longe = candidata({ cep: '01310-100' })

    // Act
    const escolha = escolher(OFERTA, [longe], HOJE)

    // Assert
    expect(escolha).toBeNull()
  })

  it('CA-2 · sem CEP, a necessidade concorre com a proximidade 0', () => {
    // Arrange
    const semCep = candidata({ cep: null })

    // Act
    const escolha = escolher(OFERTA, [semCep], HOJE)

    // Assert
    expect(escolha?.componentes.proximidade).toBe(0)
  })

  it('CA-2 · sem CEP do doador, todas concorrem com a proximidade 0', () => {
    // Act
    const escolha = escolher({ ...OFERTA, cep: null }, [candidata({ cep: '01310-100' })], HOJE)

    // Assert
    expect(escolha?.componentes.proximidade).toBe(0)
  })

  it('CA-1 · a necessidade de maior pontuação ganha', () => {
    // Arrange
    const baixa = candidata({ necessidadeId: 'baixa', prioridade: 'baixa' })
    const alta = candidata({ necessidadeId: 'alta', prioridade: 'alta' })

    // Act
    const escolha = escolher(OFERTA, [baixa, alta], HOJE)

    // Assert
    expect(escolha?.candidata.necessidadeId).toBe('alta')
  })

  it('CA-6 · no empate, ganha a necessidade registrada primeiro', () => {
    // Arrange
    const nova = candidata({ necessidadeId: 'nova', criadaEm: new Date('2026-12-05T10:00:00Z') })
    const antiga = candidata({
      necessidadeId: 'antiga',
      criadaEm: new Date('2026-12-02T10:00:00Z'),
    })

    // Act
    const escolha = escolher(OFERTA, [nova, antiga], HOJE)

    // Assert
    expect(escolha?.candidata.necessidadeId).toBe('antiga')
  })

  it('CA-3 · sem candidatas, ninguém é escolhido', () => {
    // Act
    const escolha = escolher(OFERTA, [], HOJE)

    // Assert
    expect(escolha).toBeNull()
  })
})

describe('Prazo para responder', () => {
  it.each(['2026-12-10', '2026-12-11', '2026-12-12'])(
    'CA-8 · a validade em %s, até 3 dias contando hoje, dá 2 horas',
    (validade) => {
      // Act
      const prazo = prazoParaResponder(validade, HOJE)

      // Assert
      expect(prazo).toBe(DUAS_HORAS)
    },
  )

  it('CA-8 · a validade no quarto dia dá 24 horas', () => {
    // Act
    const prazo = prazoParaResponder('2026-12-13', HOJE)

    // Assert
    expect(prazo).toBe(UM_DIA)
  })
})

describe('Configuração do admin (SPEC-021)', () => {
  const AJUSTADA = {
    pesos: { prioridade: 40, urgencia: 20, proximidade: 20, equidade: 20 },
    prazoPereciveisHoras: 6,
    prazoDemaisHoras: 48,
    digitosDoCep: 3,
  }

  it('CA-8 · a pontuação usa os pesos salvos', () => {
    // Act
    const total = pontuacao(
      { prioridade: 100, urgencia: 50, proximidade: 0, equidade: 100 },
      AJUSTADA.pesos,
    )

    // Assert
    expect(total).toBe(70)
  })

  it('CA-9 · a oferta perecível recebe o prazo salvo para perecíveis', () => {
    // Act
    const prazo = prazoParaResponder('2026-12-11', HOJE, AJUSTADA)

    // Assert
    expect(prazo).toBe(6 * 60 * 60 * 1000)
  })

  it('CA-9 · a oferta não perecível recebe o prazo salvo para as demais', () => {
    // Act
    const prazo = prazoParaResponder('2026-12-20', HOJE, AJUSTADA)

    // Assert
    expect(prazo).toBe(48 * 60 * 60 * 1000)
  })

  it('CA-10 · com 3 dígitos do CEP, fica de fora o CEP com só os 2 primeiros iguais', () => {
    // Arrange
    const doisDigitos = candidata({ cep: '60990-000' })

    // Act
    const escolha = escolher(OFERTA, [doisDigitos], HOJE, AJUSTADA)

    // Assert
    expect(escolha).toBeNull()
  })

  it('CA-10 · com 3 dígitos do CEP, concorre o CEP com os 3 primeiros iguais', () => {
    // Arrange
    const tresDigitos = candidata({ cep: '60199-000' })

    // Act
    const escolha = escolher(OFERTA, [tresDigitos], HOJE, AJUSTADA)

    // Assert
    expect(escolha).not.toBeNull()
  })
})
