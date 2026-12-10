import type { NecessidadesService as Dependencia } from './necessidades.service.js'
import { NecessidadesVencidas } from './necessidades-vencidas.js'

function montar() {
  const dependencia = { encerrarVencidas: vi.fn().mockResolvedValue(undefined) }
  const agendador = new NecessidadesVencidas(dependencia as unknown as Dependencia)
  return { agendador, chamada: dependencia.encerrarVencidas }
}

describe('NecessidadesVencidas', () => {
  it('roda a rodada', async () => {
    // Arrange
    const { agendador, chamada } = montar()

    // Act
    await agendador.verificar()

    // Assert
    expect(chamada).toHaveBeenCalledTimes(1)
  })

  it('não começa uma rodada enquanto a anterior não termina', async () => {
    // Arrange
    const { agendador, chamada } = montar()
    chamada.mockReturnValueOnce(new Promise(() => {}))
    void agendador.verificar()

    // Act
    await agendador.verificar()

    // Assert
    expect(chamada).toHaveBeenCalledTimes(1)
  })

  it('volta a rodar depois que a anterior falha', async () => {
    // Arrange
    const { agendador, chamada } = montar()
    chamada.mockRejectedValueOnce(new Error('banco fora'))
    await agendador.verificar().catch(() => {})

    // Act
    await agendador.verificar()

    // Assert
    expect(chamada).toHaveBeenCalledTimes(2)
  })
})
