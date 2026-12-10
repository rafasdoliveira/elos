import { Module } from '@nestjs/common'

import { DenunciasController } from './denuncias.controller.js'
import { DenunciasService } from './denuncias.service.js'

@Module({
  controllers: [DenunciasController],
  providers: [DenunciasService],
})
export class DenunciasModule {}
