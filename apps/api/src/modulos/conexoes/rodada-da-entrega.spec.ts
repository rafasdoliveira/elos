import type { EsperaDaEntregaService } from './espera-da-entrega.service.js'
import { RodadaDaEntrega } from './rodada-da-entrega.js'
import type { TentativasDeEntregaService } from './tentativas-de-entrega.service.js'

function montar() {
  const ordem: string[] = []
  const espera = { rodada: vi.fn(async () => void ordem.push('prazo')) }
  const tentativas = { rodada: vi.fn(async () => void ordem.push('novo pedido')) }
  const agendador = new RodadaDaEntrega(
    espera as unknown as EsperaDaEntregaService,
    tentativas as unknown as TentativasDeEntregaService,
  )
  return { agendador, espera, tentativas, ordem }
}

describe('RodadaDaEntrega', () => {
  it('confere o prazo antes de pedir de novo, com o mesmo horário', async () => {
    // Arrange
    const { agendador, espera, tentativas, ordem } = montar()

    // Act
    await agendador.rodar()

    // Assert
    expect(ordem).toEqual(['prazo', 'novo pedido'])
    expect(espera.rodada.mock.calls[0]).toEqual(tentativas.rodada.mock.calls[0])
  })

  it('não começa uma rodada enquanto a anterior não termina', async () => {
    // Arrange
    const { agendador, espera } = montar()
    espera.rodada.mockReturnValueOnce(new Promise(() => {}))
    void agendador.rodar()

    // Act
    await agendador.rodar()

    // Assert
    expect(espera.rodada).toHaveBeenCalledTimes(1)
  })

  it('volta a rodar depois que a anterior falha', async () => {
    // Arrange
    const { agendador, espera } = montar()
    espera.rodada.mockRejectedValueOnce(new Error('banco fora'))
    await agendador.rodar().catch(() => {})

    // Act
    await agendador.rodar()

    // Assert
    expect(espera.rodada).toHaveBeenCalledTimes(2)
  })
})
