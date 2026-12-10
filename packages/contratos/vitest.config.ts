import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // ADR-016: lcov para o SonarQube Cloud e mínimo de 80% de linhas e de branches. Ligada pelo
    // --coverage do script test, para um arquivo de teste rodar sozinho sem esbarrar no mínimo
    coverage: {
      provider: 'v8',
      // Caminhos do lcov a partir da raiz do repositório, de onde o SonarQube lê as fontes
      reporter: ['text-summary', ['lcov', { projectRoot: '../..' }]],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
      thresholds: { lines: 80, branches: 80 },
    },
  },
})
