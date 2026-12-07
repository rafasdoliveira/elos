import { Injectable } from '@nestjs/common'
import { PinoLogger } from 'nestjs-pino'

export interface MensagemDeEmail {
  para: string
  assunto: string
  texto: string
}

// Módulos dependem desta classe, nunca do SDK do Resend (ADR-015)
export abstract class EnvioDeEmail {
  abstract enviar(mensagem: MensagemDeEmail): Promise<void>
}

// Desenvolvimento, testes e CI: o e-mail vai para o log em vez de ser enviado (ADR-015). O endereço
// do destinatário não vai para o log (ADR-014); o texto vai, para o link poder ser aberto
// PENDENTE: envio pelo Resend em homologação e produção (#20)
@Injectable()
export class EmailNoLog extends EnvioDeEmail {
  // PinoLogger direto, como no DoadoresService: não depende da ordem de carga dos módulos
  constructor(private readonly logger: PinoLogger) {
    super()
    this.logger.setContext('email')
  }

  enviar({ assunto, texto }: MensagemDeEmail): Promise<void> {
    this.logger.info({ assunto, texto }, 'email.registrado')
    return Promise.resolve()
  }
}
