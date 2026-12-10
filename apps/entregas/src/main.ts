import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module.js'

async function iniciar() {
  // O corpo cru confere a assinatura do webhook do simulador (SPEC-023)
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true })
  app.useLogger(app.get(Logger))
  await app.listen(process.env.ENTREGAS_PORTA || 3001)
}
await iniciar()
