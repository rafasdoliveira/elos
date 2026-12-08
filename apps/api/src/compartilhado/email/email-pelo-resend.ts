import type { PinoLogger } from 'nestjs-pino'
import type { CreateEmailOptions, CreateEmailResponse } from 'resend'

import { EnvioDeEmail, type MensagemDeEmail } from './envio-de-email.js'

// Só o que a api usa do SDK: os testes trocam o cliente sem chamar o Resend
export interface ClienteDoResend {
  send(mensagem: CreateEmailOptions): Promise<CreateEmailResponse>
}

export interface OpcoesDoResend {
  remetente: string
  // Só em homologação: e-mail para fora da lista não sai, para não chegar a pessoas reais (ADR-015)
  destinosPermitidos?: ReadonlySet<string>
}

// "a@x.com, B@y.com" vira {a@x.com, b@y.com}; vazio, nenhum destino
export function lerDestinosPermitidos(valor: string | undefined): ReadonlySet<string> {
  return new Set(
    (valor ?? '')
      .split(/[,;]/)
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email !== ''),
  )
}

// Homologação e produção, com RESEND_CHAVE (ADR-015). A falha vai para o log com o trace id (o
// PinoLogger o põe em toda linha) e volta como erro: quem chamou decide, e nenhum serviço desfaz a
// ação por causa do e-mail. O destinatário e o texto nunca vão para o log (ADR-014)
export class EmailPeloResend extends EnvioDeEmail {
  constructor(
    private readonly logger: PinoLogger,
    private readonly cliente: ClienteDoResend,
    private readonly opcoes: OpcoesDoResend,
  ) {
    super()
    this.logger.setContext('email')
  }

  async enviar({ para, assunto, texto }: MensagemDeEmail): Promise<void> {
    const permitidos = this.opcoes.destinosPermitidos
    if (permitidos && !permitidos.has(para.trim().toLowerCase())) {
      this.logger.info({ assunto }, 'email.fora-da-lista-de-homologacao')
      return
    }

    const { data, error } = await this.cliente.send({
      from: this.opcoes.remetente,
      to: para,
      subject: assunto,
      text: texto,
    })
    if (error) {
      // O message do Resend pode repetir o endereço: só o código e o status vão para o log
      this.logger.error({ assunto, erro: error.name, status: error.statusCode }, 'email.falhou')
      throw new Error(`O Resend recusou o e-mail: ${error.name}`)
    }
    this.logger.info({ assunto, id: data.id }, 'email.enviado')
  }
}
