import { renderizarRotas } from '@/testes/renderizar'

import { TituloDaAba, tituloDaRota } from './TituloDaAba'

describe('título da aba', () => {
  it.each([
    ['/', 'Elos'],
    ['/entrar', 'Entrar · Elos'],
    ['/instituicao/propostas', 'Propostas · Elos'],
    ['/instituicao/propostas/abc', 'Proposta · Elos'],
    ['/admin/cadastros/abc', 'Conferir cadastro · Elos'],
    ['/doador/ofertas/abc/retirada', 'Retirada · Elos'],
  ])('%s vira "%s"', (rota, titulo) => {
    // Act
    const resultado = tituloDaRota(rota)

    // Assert
    expect(resultado).toBe(titulo)
  })

  it('rota desconhecida vira "Página não encontrada"', () => {
    // Act
    const resultado = tituloDaRota('/nao-existe')

    // Assert
    expect(resultado).toBe('Página não encontrada · Elos')
  })

  it('troca o título da aba ao montar', () => {
    // Act
    renderizarRotas([{ path: '/doador', element: <TituloDaAba /> }], '/doador')

    // Assert
    expect(document.title).toBe('Painel do doador · Elos')
  })
})
