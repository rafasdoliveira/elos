import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'
import { Resend } from 'resend'

import { EmailPeloResend, lerDestinosPermitidos } from './email-pelo-resend.js'
import { EmailNoLog, EnvioDeEmail } from './envio-de-email.js'

// Com RESEND_CHAVE, envia pelo Resend; sem ela, só registra no log (ADR-015). A chave sem remetente
// impede a api de subir, como o JWT_SEGREDO: sem a conferência, todo envio falharia em silêncio
export function criarEnvioDeEmail(logger: PinoLogger, config: ConfigService): EnvioDeEmail {
  const chave = config.get<string>('RESEND_CHAVE')
  if (!chave) return new EmailNoLog(logger, config)

  const remetente = config.get<string>('EMAIL_REMETENTE')
  if (!remetente) {
    throw new Error('Com RESEND_CHAVE, o EMAIL_REMETENTE é obrigatório (ver o .env.example).')
  }
  const homologacao = config.get<string>('AMBIENTE') === 'homologacao'
  return new EmailPeloResend(logger, new Resend(chave).emails, {
    remetente,
    destinosPermitidos: homologacao
      ? lerDestinosPermitidos(config.get<string>('EMAIL_DESTINOS_PERMITIDOS'))
      : undefined,
  })
}

@Global()
@Module({
  providers: [
    { provide: EnvioDeEmail, inject: [PinoLogger, ConfigService], useFactory: criarEnvioDeEmail },
  ],
  exports: [EnvioDeEmail],
})
export class EmailModule {}
