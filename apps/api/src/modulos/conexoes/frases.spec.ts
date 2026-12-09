import {
  componentesExplicados,
  fraseDaEquidade,
  fraseDaProximidade,
  fraseDaUrgencia,
} from './frases.js'

describe('frases da pontuação', () => {
  it.each([
    [0, 'A validade vence hoje'],
    [1, 'A validade vence amanhã'],
    [3, 'A validade vence em 3 dias'],
  ])('CA-5 · urgência com %i dias até a validade: "%s"', (dias, frase) => {
    // Act
    const resultado = fraseDaUrgencia(dias)

    // Assert
    expect(resultado).toBe(frase)
  })

  it.each([
    [100, 'Muito perto'],
    [75, 'Perto'],
    [50, 'Mesma região'],
    [25, 'Região mais distante'],
    [0, 'Distância não informada'],
  ])('CA-5 · proximidade %i: "%s"', (nota, frase) => {
    // Act
    const resultado = fraseDaProximidade(nota)

    // Assert
    expect(resultado).toBe(frase)
  })

  it.each([
    [null, 0, 'Nenhuma doação recebida ainda; 0 doações aceitas nos últimos 30 dias'],
    [20, 1, 'Sem doações há 20 dias; 1 doação aceita nos últimos 30 dias'],
    [1, 3, 'Sem doações há 1 dia; 3 doações aceitas nos últimos 30 dias'],
  ])('CA-5 · equidade com %s dias e %i aceitas', (dias, aceitas, frase) => {
    // Act
    const resultado = fraseDaEquidade(dias, aceitas)

    // Assert
    expect(resultado).toBe(frase)
  })

  it('CA-5 · explica os quatro componentes, na ordem, com o nome, a nota e a frase', () => {
    // Act
    const componentes = componentesExplicados({
      prioridadeDaNecessidade: 'alta',
      notas: { prioridade: 100, urgencia: 86, proximidade: 100, equidade: 100 },
      diasAteAValidade: 1,
      diasSemDoacao: null,
      aceitasEm30Dias: 0,
    })

    // Assert
    expect(componentes).toEqual([
      { nome: 'Prioridade', nota: 100, frase: 'Prioridade alta da necessidade' },
      { nome: 'Urgência', nota: 86, frase: 'A validade vence amanhã' },
      { nome: 'Proximidade', nota: 100, frase: 'Muito perto' },
      {
        nome: 'Equidade',
        nota: 100,
        frase: 'Nenhuma doação recebida ainda; 0 doações aceitas nos últimos 30 dias',
      },
    ])
  })
})
