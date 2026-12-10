import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    // ADR-016: lcov para o SonarQube Cloud e mínimo de 80% de linhas e de branches. Ligada pelo
    // --coverage do script test, para um arquivo de teste rodar sozinho sem esbarrar no mínimo
    coverage: {
      provider: 'v8',
      // Caminhos do lcov a partir da raiz do repositório, de onde o SonarQube lê as fontes
      reporter: ['text-summary', ['lcov', { projectRoot: '../..' }]],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      exclude: [
        '**/*.spec.ts',
        '**/*.e2e-spec.ts',
        'src/main.ts',
        'src/**/*.module.ts',
        // Cobertos pelo e2e (ADR-016)
        'src/**/*.controller.ts',
        'src/generated/**',
        // Pontos de entrada e configuração, sem regra: scripts, a carga do OpenTelemetry e o
        // dublê do e-mail usado nos testes
        'src/criar-admin.ts',
        'src/instrumentacao.ts',
        'src/demonstracao/dados.ts',
        'src/demonstracao/demonstracao.ts',
        'src/demonstracao/semear.ts',
        'src/compartilhado/email/email-falso.ts',
      ],
      thresholds: { lines: 80, branches: 80 },
    },
  },
})
