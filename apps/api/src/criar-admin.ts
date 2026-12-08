// Cria o primeiro admin (SPEC-002, CA-25): pnpm --filter @elos/api admin:criar, com ADMIN_EMAIL e
// ADMIN_SENHA no ambiente. A senha vem do ambiente, e não de argumento, para não ficar no histórico
import { existsSync } from 'node:fs'

import { ConfigService } from '@nestjs/config'

import { PrismaService } from './compartilhado/prisma/prisma.service.js'
import { criarPrimeiroAdmin } from './modulos/auth/primeiro-admin.js'

// O mesmo .env da raiz que a api lê no desenvolvimento; na imagem, as variáveis vêm do ambiente
const ENV_DA_RAIZ = '../../.env'
if (existsSync(ENV_DA_RAIZ)) process.loadEnvFile(ENV_DA_RAIZ)

const prisma = new PrismaService(new ConfigService())
try {
  await criarPrimeiroAdmin(prisma, {
    email: process.env.ADMIN_EMAIL ?? '',
    senha: process.env.ADMIN_SENHA ?? '',
  })
  process.stdout.write('Admin criado.\n')
} catch (erro) {
  process.stderr.write(`${erro instanceof Error ? erro.message : String(erro)}\n`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
