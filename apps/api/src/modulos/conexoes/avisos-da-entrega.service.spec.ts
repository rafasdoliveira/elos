import { Logger } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { AvisosDaEntregaService } from './avisos-da-entrega.service.js'

const DESTINO = {
  propostaId: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
  contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
  email: 'instituicao@elos.test',
  produto: 'Arroz',
}

function montar() {
  const registrar = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
  const email = { enviar: vi.fn().mockRejectedValue(new Error('fora do ar')) }
  const service = new AvisosDaEntregaService(
    email as unknown as EnvioDeEmail,
    { get: () => undefined } as unknown as ConfigService,
  )
  return { service, registrar }
}

describe('AvisosDaEntregaService', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('CA-23 · a falha no e-mail da devolução vai ao log só com o id da conta', async () => {
    // Arrange
    const { service, registrar } = montar()

    // Act
    await service.devolvida(DESTINO, 'prazo')

    // Assert
    expect(registrar).toHaveBeenCalledWith(
      { acao: 'email.devolucao.falhou', contaId: DESTINO.contaId },
      'email.devolucao.falhou',
    )
  })

  it('CA-23 · a falha no e-mail do novo valor vai ao log só com o id da conta', async () => {
    // Arrange
    const { service, registrar } = montar()

    // Act
    await service.novoValor(DESTINO, { novo: 1400, confirmado: 1308, esperaAte: new Date() })

    // Assert
    expect(registrar).toHaveBeenCalledWith(
      { acao: 'email.valor.falhou', contaId: DESTINO.contaId },
      'email.valor.falhou',
    )
  })
})
