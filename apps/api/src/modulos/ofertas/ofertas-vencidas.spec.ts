import type { OfertasService as Dependencia } from './ofertas.service.js'
import { OfertasVencidas } from './ofertas-vencidas.js'

function montar() {
  const dependencia = { expirarVencidas: vi.fn().mockResolvedValue(undefined) }
  const agendador = new OfertasVencidas(dependencia as unknown as Dependencia)
  return { agendador, chamada: dependencia.expirarVencidas }
}

describe('OfertasVencidas', () => {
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
