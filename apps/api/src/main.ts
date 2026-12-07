import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module.js'

async function iniciar() {
  // bufferLogs guarda os logs da inicialização até o pino assumir, para saírem no mesmo formato
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true })
  app.useLogger(app.get(Logger))
  // A api só recebe tráfego do nginx de borda, numa rede Docker privada; o req.ip passa a ser o IP de
  // quem usa, que o nginx repassa (ADR-033). Sem isto, o limite de tentativas valeria por nginx
  app.set('trust proxy', 'uniquelocal')
  app.enableCors({ origin: process.env.WEB_URL ?? 'http://localhost:5173' })
  await app.listen(process.env.PORT ?? 3000)
}
await iniciar()
