import { Module } from '@nestjs/common'

import { RodadaDosWebhooks } from './rodada-dos-webhooks.js'
import { WebhooksService } from './webhooks.service.js'

@Module({ providers: [WebhooksService, RodadaDosWebhooks] })
export class WebhooksModule {}
