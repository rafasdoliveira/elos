import { existsSync } from 'node:fs'

import { defineConfig } from 'vitest/config'

const ENV_DA_RAIZ = '../../.env'
if (existsSync(ENV_DA_RAIZ)) process.loadEnvFile(ENV_DA_RAIZ)

// O mesmo PostgreSQL da api (pnpm banco ou o do CI), num database só dos testes. O migrate deploy
// cria o database que faltar
const url = new URL(process.env.DATABASE_URL || 'postgresql://elos:elos@localhost:5432/elos')
url.pathname = '/entregas_teste'
process.env.ENTREGAS_DATABASE_URL = url.href

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/preparar-banco.ts'],
    fileParallelism: false,
    env: {
      ENTREGAS_DATABASE_URL: url.href,
      ENTREGAS_TOKEN: 'token-so-dos-testes-e2e-nunca-usado-fora-deles',
      SIMULADOR_URL: 'http://simulador.invalid',
      SIMULADOR_CHAVE_DE_API: 'chave-so-dos-testes-e2e-nunca-usada-fora-deles',
      SIMULADOR_SEGREDO_DO_WEBHOOK: 'segredo-so-dos-testes-e2e-nunca-usado-fora-deles',
      API_URL: 'http://api.invalid',
    },
  },
})
