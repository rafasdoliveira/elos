import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/preparar-banco.ts'],
    // Valores só dos testes: o CI não tem .env, e o segredo do JWT é obrigatório (ADR-012)
    env: {
      JWT_SEGREDO: 'segredo-so-dos-testes-e2e-nunca-usado-fora-deles',
      WEB_URL: 'http://localhost:5173',
    },
  },
})
