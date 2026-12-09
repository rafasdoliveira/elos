import { EnvioDeEmail, type MensagemDeEmail } from './envio-de-email.js'

// Para os testes: guarda os envios em vez de mandar ou registrar no log (ADR-015). No e2e, entra
// com overrideProvider(EnvioDeEmail).useValue(new EmailFalso())
export class EmailFalso extends EnvioDeEmail {
  readonly enviados: MensagemDeEmail[] = []

  enviar(mensagem: MensagemDeEmail): Promise<void> {
    this.enviados.push(mensagem)
    return Promise.resolve()
  }

  limpar(): void {
    this.enviados.length = 0
  }
}
