import { Module } from '@nestjs/common'

import { ServicoDeEntregas } from './servico-de-entregas.js'

@Module({ providers: [ServicoDeEntregas], exports: [ServicoDeEntregas] })
export class EntregasModule {}
