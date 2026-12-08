import type { PinoLogger } from 'nestjs-pino'

import { EmailPeloResend, lerDestinosPermitidos, type OpcoesDoResend } from './email-pelo-resend.js'

const MENSAGEM = {
  para: 'maria@exemplo.com',
  assunto: 'Crie uma nova senha no Elos',
  texto: 'https://elos.exemplo.dev/nova-senha?token=token-secreto',
}

const REMETENTE = 'Elos <nao-responda@exemplo.dev>'

function montar(opcoes: Partial<OpcoesDoResend> = {}, resposta?: unknown) {
  const logger = { info: vi.fn(), error: vi.fn(), setContext: vi.fn() }
  const cliente = {
    send: vi.fn().mockResolvedValue(resposta ?? { data: { id: 'email-1' }, error: null }),
  }
  const email = new EmailPeloResend(logger as unknown as PinoLogger, cliente, {
    remetente: REMETENTE,
    ...opcoes,
  })
  return { email, logger, cliente }
}

const RECUSA = {
  data: null,
  error: { name: 'validation_error', statusCode: 422, message: 'Invalid `to`: maria@exemplo.com' },
}

describe('EmailPeloResend', () => {
  it('envia pelo Resend com o remetente, o destinatário, o assunto e o texto', async () => {
    // Arrange
    const { email, cliente } = montar()

    // Act
    await email.enviar(MENSAGEM)

    // Assert
    expect(cliente.send).toHaveBeenCalledWith({
      from: REMETENTE,
      to: MENSAGEM.para,
      subject: MENSAGEM.assunto,
      text: MENSAGEM.texto,
    })
  })

  it('registra o envio com o id do Resend, sem o destinatário nem o texto', async () => {
    // Arrange
    const { email, logger } = montar()

    // Act
    await email.enviar(MENSAGEM)

    // Assert
    expect(logger.info).toHaveBeenCalledWith(
      { assunto: MENSAGEM.assunto, id: 'email-1' },
      'email.enviado',
    )
  })

  it('em homologação, envia para o endereço da lista, sem diferença de maiúsculas', async () => {
    // Arrange
    const { email, cliente } = montar({
      destinosPermitidos: lerDestinosPermitidos('Maria@Exemplo.com'),
    })

    // Act
    await email.enviar(MENSAGEM)

    // Assert
    expect(cliente.send).toHaveBeenCalledTimes(1)
  })

  it('em homologação, não envia para fora da lista e registra só o assunto', async () => {
    // Arrange
    const { email, cliente, logger } = montar({
      destinosPermitidos: lerDestinosPermitidos('equipe@exemplo.com'),
    })

    // Act
    await email.enviar(MENSAGEM)

    // Assert
    expect(cliente.send).not.toHaveBeenCalled()
    expect(logger.info).toHaveBeenCalledWith(
      { assunto: MENSAGEM.assunto },
      'email.fora-da-lista-de-homologacao',
    )
  })

  it('em homologação, com a lista vazia, não envia nada', async () => {
    // Arrange
    const { email, cliente } = montar({ destinosPermitidos: lerDestinosPermitidos('') })

    // Act
    await email.enviar(MENSAGEM)

    // Assert
    expect(cliente.send).not.toHaveBeenCalled()
  })

  it('na recusa do Resend, rejeita com o código do erro', async () => {
    // Arrange
    const { email } = montar({}, RECUSA)

    // Act
    const envio = email.enviar(MENSAGEM)

    // Assert
    await expect(envio).rejects.toThrow('validation_error')
  })

  it('na recusa do Resend, registra o código e o status, sem a mensagem, que traz o endereço', async () => {
    // Arrange
    const { email, logger } = montar({}, RECUSA)

    // Act
    await email.enviar(MENSAGEM).catch(() => undefined)

    // Assert
    expect(logger.error).toHaveBeenCalledWith(
      { assunto: MENSAGEM.assunto, erro: 'validation_error', status: 422 },
      'email.falhou',
    )
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('maria@exemplo.com')
  })
})

describe('lerDestinosPermitidos', () => {
  it('separa por vírgula ou ponto e vírgula, tira os espaços e passa para minúsculas', () => {
    // Arrange
    const valor = ' A@exemplo.com; b@exemplo.com ,, '

    // Act
    const destinos = lerDestinosPermitidos(valor)

    // Assert
    expect([...destinos]).toEqual(['a@exemplo.com', 'b@exemplo.com'])
  })
})
