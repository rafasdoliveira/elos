import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import { EmailNoLog } from './envio-de-email.js'

const MENSAGEM = {
  para: 'maria@exemplo.com',
  assunto: 'Crie uma nova senha no Elos',
  texto: 'https://elos.exemplo.dev/nova-senha?token=token-secreto',
}

function montar(ambiente: string) {
  const logger = { info: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue(ambiente) }
  const email = new EmailNoLog(logger as unknown as PinoLogger, config as unknown as ConfigService)
  return { email, logger }
}

describe('EmailNoLog', () => {
  it('CA-26 · em produção, não grava no log o texto do e-mail sensível, com o token', async () => {
    // Arrange
    const { email, logger } = montar('producao')

    // Act
    await email.enviar({ ...MENSAGEM, sensivel: true })

    // Assert
    expect(logger.info).toHaveBeenCalledWith({ assunto: MENSAGEM.assunto }, 'email.registrado')
  })

  it('CA-26 · em homologação, também não grava o texto do e-mail sensível', async () => {
    // Arrange
    const { email, logger } = montar('homologacao')

    // Act
    await email.enviar({ ...MENSAGEM, sensivel: true })

    // Assert
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('token-secreto')
  })

  it('no desenvolvimento, grava o texto para o link poder ser aberto', async () => {
    // Arrange
    const { email, logger } = montar('desenvolvimento')

    // Act
    await email.enviar({ ...MENSAGEM, sensivel: true })

    // Assert
    expect(logger.info).toHaveBeenCalledWith(
      { assunto: MENSAGEM.assunto, texto: MENSAGEM.texto },
      'email.registrado',
    )
  })

  it('nunca grava o destinatário', async () => {
    // Arrange
    const { email, logger } = montar('desenvolvimento')

    // Act
    await email.enviar(MENSAGEM)

    // Assert
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('maria@exemplo.com')
  })
})
