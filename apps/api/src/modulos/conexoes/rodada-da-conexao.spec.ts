import type { ConexoesService as Dependencia } from './conexoes.service.js'
import { RodadaDaConexao } from './rodada-da-conexao.js'

function montar() {
  const dependencia = { rodada: vi.fn().mockResolvedValue(undefined) }
  const agendador = new RodadaDaConexao(dependencia as unknown as Dependencia)
  return { agendador, chamada: dependencia.rodada }
}

describe('RodadaDaConexao', () => {
  it('roda a rodada', async () => {
    // Arrange
    const { agendador, chamada } = montar()

    // Act
    await agendador.rodar()

    // Assert
    expect(chamada).toHaveBeenCalledTimes(1)
  })

  it('não começa uma rodada enquanto a anterior não termina', async () => {
    // Arrange
    const { agendador, chamada } = montar()
    chamada.mockReturnValueOnce(new Promise(() => {}))
    void agendador.rodar()

    // Act
    await agendador.rodar()

    // Assert
    expect(chamada).toHaveBeenCalledTimes(1)
  })

  it('volta a rodar depois que a anterior falha', async () => {
    // Arrange
    const { agendador, chamada } = montar()
    chamada.mockRejectedValueOnce(new Error('banco fora'))
    await agendador.rodar().catch(() => {})

    // Act
    await agendador.rodar()

    // Assert
    expect(chamada).toHaveBeenCalledTimes(2)
  })
})
