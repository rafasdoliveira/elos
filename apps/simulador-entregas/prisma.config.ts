import { existsSync } from 'node:fs'

import { defineConfig } from 'prisma/config'

// O .env fica na raiz do monorepo; no CI as variáveis vêm do ambiente
const ENV_DA_RAIZ = '../../.env'
if (existsSync(ENV_DA_RAIZ)) process.loadEnvFile(ENV_DA_RAIZ)

// Sem SIMULADOR_DATABASE_URL o generate funciona (não conecta); migrate e studio avisam que falta a URL
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.SIMULADOR_DATABASE_URL ?? '' },
})
