import { Injectable, type OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../../generated/prisma/client.js'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    // A conexão só é aberta na primeira consulta: o simulador sobe mesmo com o banco fora
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('SIMULADOR_DATABASE_URL'),
      }),
    })
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}
