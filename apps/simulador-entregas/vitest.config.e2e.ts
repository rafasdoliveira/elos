import { existsSync } from 'node:fs'

import argon2 from 'argon2'
import { defineConfig } from 'vitest/config'

const ENV_DA_RAIZ = '../../.env'
if (existsSync(ENV_DA_RAIZ)) process.loadEnvFile(ENV_DA_RAIZ)

// O mesmo PostgreSQL da api (pnpm banco ou o do CI), num database só dos testes: a rodada de avanço
// e a limpeza mexem em todos os pedidos, e os do desenvolvimento não podem entrar nelas. O
// migrate deploy cria o database que faltar
const url = new URL(process.env.DATABASE_URL || 'postgresql://elos:elos@localhost:5432/elos')
url.pathname = '/simulador_entregas_teste'
process.env.SIMULADOR_DATABASE_URL = url.href

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/preparar-banco.ts'],
    fileParallelism: false,
    // ADR-016, pelo e2e: o simulador é testado de ponta a ponta, com o banco real (decisão do dono na
    // #17). lcov para o SonarQube Cloud e mínimo de 80% de linhas e de branches, ligada pelo --coverage do
    // script test:e2e
    coverage: {
      provider: 'v8',
      // Caminhos do lcov a partir da raiz do repositório, de onde o SonarQube lê as fontes
      reporter: ['text-summary', ['lcov', { projectRoot: '../..' }]],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      exclude: ['**/*.spec.ts', 'src/main.ts', 'src/**/*.module.ts', 'src/generated/**'],
      thresholds: { lines: 80, branches: 80 },
    },
    env: {
      SIMULADOR_DATABASE_URL: url.href,
      SIMULADOR_CHAVE_DE_API: 'chave-so-dos-testes-e2e-nunca-usada-fora-deles',
      SIMULADOR_SEGREDO_DO_WEBHOOK: 'segredo-so-dos-testes-e2e-nunca-usado-fora-deles',
      ENTREGAS_URL: 'http://entregas.invalid',
      SIMULADOR_OPERADOR_USUARIO: 'operador',
      // A senha dos testes é a de test/apoio.ts
      SIMULADOR_OPERADOR_SENHA_HASH: await argon2.hash('senha-so-dos-testes-e2e', {
        type: argon2.argon2id,
      }),
    },
  },
})
