import { ErroDaApi } from './api'
import { criarClienteDeConsultas } from './consultas'

type Tentar = (falhas: number, erro: unknown) => boolean

function regraDeNovaTentativa(opcoes?: { semNovaTentativa: boolean }) {
  return criarClienteDeConsultas(() => {}, opcoes).getDefaultOptions().queries?.retry
}

describe('criarClienteDeConsultas', () => {
  it.each([500, 503])('tenta de novo a falha passageira (status %i)', (status) => {
    // Arrange
    const tentar = regraDeNovaTentativa() as Tentar

    // Act
    const resultado = tentar(0, new ErroDaApi(status, 'Falhou.'))

    // Assert
    expect(resultado).toBe(true)
  })

  it('para depois de duas falhas', () => {
    // Arrange
    const tentar = regraDeNovaTentativa() as Tentar

    // Act
    const resultado = tentar(2, new ErroDaApi(503, 'Falhou.'))

    // Assert
    expect(resultado).toBe(false)
  })

  it.each([400, 401, 404, 409])('não tenta de novo o erro %i', (status) => {
    // Arrange
    const tentar = regraDeNovaTentativa() as Tentar

    // Act
    const resultado = tentar(0, new ErroDaApi(status, 'Recusado.'))

    // Assert
    expect(resultado).toBe(false)
  })

  it('nos testes, pode desligar a nova tentativa', () => {
    // Act
    const regra = regraDeNovaTentativa({ semNovaTentativa: true })

    // Assert
    expect(regra).toBe(false)
  })
})
