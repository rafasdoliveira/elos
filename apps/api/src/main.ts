import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module.js'

async function iniciar() {
  // bufferLogs guarda os logs da inicialização até o pino assumir, para saírem no mesmo formato
  const app = await NestFactory.create(AppModule, { bufferLogs: true })
  app.useLogger(app.get(Logger))
  app.enableCors({ origin: process.env.WEB_URL ?? 'http://localhost:5173' })
  await app.listen(process.env.PORT ?? 3000)
}
await iniciar()
