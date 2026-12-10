import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'

import { GuardaDaChave } from './guarda-da-chave.js'

@Module({ providers: [{ provide: APP_GUARD, useClass: GuardaDaChave }] })
export class AcessoModule {}
