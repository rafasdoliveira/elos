import { Module } from '@nestjs/common'

import { ImpactoController } from './impacto.controller.js'
import { ImpactoService } from './impacto.service.js'

@Module({ controllers: [ImpactoController], providers: [ImpactoService] })
export class ImpactoModule {}
