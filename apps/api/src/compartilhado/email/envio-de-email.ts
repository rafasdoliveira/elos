import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'

export interface MensagemDeEmail {
  para: string
  assunto: string
  texto: string
  // O texto dá acesso à conta (link de nova senha): fora do desenvolvimento, não vai para o log
  sensivel?: boolean
}

// Módulos dependem desta classe, nunca do SDK do Resend (ADR-015)
export abstract class EnvioDeEmail {
  abstract enviar(mensagem: MensagemDeEmail): Promise<void>
}

const AMBIENTES_COMPARTILHADOS = new Set(['homologacao', 'producao'])

// Desenvolvimento, testes e CI: o e-mail vai para o log em vez de ser enviado (ADR-015). O endereço
// do destinatário não vai para o log (ADR-014); o texto vai, para o link poder ser aberto, exceto o
// sensível em homologação e produção, onde quem lê o log tomaria a conta de outra pessoa
// PENDENTE: envio pelo Resend em homologação e produção (#20)
@Injectable()
export class EmailNoLog extends EnvioDeEmail {
  // PinoLogger direto, como no DoadoresService: não depende da ordem de carga dos módulos
  private readonly compartilhado: boolean

  constructor(
    private readonly logger: PinoLogger,
    config: ConfigService,
  ) {
    super()
    this.logger.setContext('email')
    this.compartilhado = AMBIENTES_COMPARTILHADOS.has(config.get<string>('AMBIENTE') ?? '')
  }

  enviar({ assunto, texto, sensivel }: MensagemDeEmail): Promise<void> {
    this.logger.info(
      sensivel && this.compartilhado ? { assunto } : { assunto, texto },
      'email.registrado',
    )
    return Promise.resolve()
  }
}
