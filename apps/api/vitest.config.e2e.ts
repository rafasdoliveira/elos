import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/preparar-banco.ts'],
    // A rodada da conexão (SPEC-010) olha todas as ofertas e necessidades do banco: um arquivo em
    // paralelo veria os dados do outro
    fileParallelism: false,
    // Valores só dos testes: o CI não tem .env, e o segredo do JWT é obrigatório (ADR-012)
    env: {
      JWT_SEGREDO: 'segredo-so-dos-testes-e2e-nunca-usado-fora-deles',
      WEB_URL: 'http://localhost:5173',
      // O serviço de entregas não sobe nos e2e da api: as chamadas a ele são trocadas no teste
      ENTREGAS_URL: 'http://entregas.invalid',
      ENTREGAS_TOKEN: 'token-de-servico-so-dos-testes-e2e-da-api',
    },
  },
})
