import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module.js'
import { servirPainel } from './compartilhado/painel/servir-painel.js'

async function iniciar() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true })
  app.useLogger(app.get(Logger))
  // Atrás do nginx da borda, o IP de quem chama vem no X-Forwarded-For: o limite de tentativas do
  // login conta por ele (SPEC-024), como na api
  app.set('trust proxy', 'uniquelocal')
  // Sem o build do painel (no pnpm simulador, por exemplo), só a API sobe; o painel roda no Vite
  servirPainel(app)
  await app.listen(process.env.SIMULADOR_PORTA || 3002)
}
await iniciar()
