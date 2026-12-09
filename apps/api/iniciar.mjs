// Ponto de entrada da imagem (ADR-010): aplica as migrations e só então sobe a api. A imagem
// distroless não tem shell, por isso o "migrate deploy && node" virou este script
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// O .bin/prisma do pnpm é um script de shell; o CLI é chamado direto pelo node
const cliDoPrisma = fileURLToPath(new URL('./node_modules/prisma/build/index.js', import.meta.url))

const migracao = spawnSync(process.execPath, [cliDoPrisma, 'migrate', 'deploy'], {
  stdio: 'inherit',
})
if (migracao.status !== 0) {
  console.error('As migrations falharam; a api não vai subir.')
  process.exit(migracao.status ?? 1)
}

// Antes do Nest: sem OTEL_EXPORTER_OTLP_ENDPOINT, não faz nada (ADR-024)
await import('./dist/instrumentacao.js')
// Mesmo processo: a api fica como PID 1 e recebe o SIGTERM do docker stop
await import('./dist/main.js')
