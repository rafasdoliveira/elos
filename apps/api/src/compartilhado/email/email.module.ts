import { Global, Module } from '@nestjs/common'

import { EmailNoLog, EnvioDeEmail } from './envio-de-email.js'

@Global()
@Module({
  providers: [{ provide: EnvioDeEmail, useClass: EmailNoLog }],
  exports: [EnvioDeEmail],
})
export class EmailModule {}
