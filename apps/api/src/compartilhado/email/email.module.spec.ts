import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import { EmailPeloResend } from './email-pelo-resend.js'
import { criarEnvioDeEmail } from './email.module.js'
import { EmailNoLog } from './envio-de-email.js'

function montar(variaveis: Record<string, string>) {
  const logger = { info: vi.fn(), error: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn((nome: string) => variaveis[nome]) }
  return () =>
    criarEnvioDeEmail(logger as unknown as PinoLogger, config as unknown as ConfigService)
}

describe('criarEnvioDeEmail', () => {
  it('sem RESEND_CHAVE, só registra no log', () => {
    // Arrange
    const criar = montar({ AMBIENTE: 'producao' })

    // Act
    const email = criar()

    // Assert
    expect(email).toBeInstanceOf(EmailNoLog)
  })

  it('com RESEND_CHAVE e EMAIL_REMETENTE, envia pelo Resend', () => {
    // Arrange
    const criar = montar({ RESEND_CHAVE: 're_teste', EMAIL_REMETENTE: 'nao-responda@exemplo.dev' })

    // Act
    const email = criar()

    // Assert
    expect(email).toBeInstanceOf(EmailPeloResend)
  })

  it('com RESEND_CHAVE e sem EMAIL_REMETENTE, a api não sobe', () => {
    // Arrange
    const criar = montar({ RESEND_CHAVE: 're_teste' })

    // Act
    const subir = () => criar()

    // Assert
    expect(subir).toThrow('EMAIL_REMETENTE')
  })
})
