import { Global, Module } from '@nestjs/common'

import { ConsultaDeCnpj } from './consulta-de-cnpj.js'

@Global()
@Module({ providers: [ConsultaDeCnpj], exports: [ConsultaDeCnpj] })
export class CnpjModule {}
