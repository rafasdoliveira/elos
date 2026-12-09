import { Module } from '@nestjs/common'

import { AdminsController, ConvitesController } from './admins.controller.js'
import { AdminsService } from './admins.service.js'

@Module({
  controllers: [AdminsController, ConvitesController],
  providers: [AdminsService],
})
export class AdminsModule {}
