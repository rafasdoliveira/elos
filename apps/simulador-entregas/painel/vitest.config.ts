import { defineConfig, mergeConfig } from 'vitest/config'

import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/testes/configurar.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      // ADR-016: lcov para o SonarQube Cloud e mínimo de 80% de linhas e de branches. Os
      // componentes (.tsx) ficam de fora da meta: ganham teste quando têm regra. Ligada pelo
      // --coverage do script test, para um arquivo de teste rodar sozinho sem esbarrar no mínimo
      coverage: {
        provider: 'v8',
        // Caminhos do lcov a partir da raiz do repositório, de onde o SonarQube lê as fontes
        reporter: ['text-summary', ['lcov', { projectRoot: '../../..' }]],
        reportsDirectory: 'coverage',
        include: ['src/**/*.ts'],
        exclude: ['src/**/*.test.ts', 'src/**/index.ts', 'src/testes/**', 'src/components/**'],
        thresholds: { lines: 80, branches: 80 },
      },
    },
  }),
)
