import { execSync } from 'node:child_process'

// Aplica as migrations no banco do e2e antes dos testes: no CI e no pnpm banco o banco nasce vazio
export default function prepararBanco(): void {
  execSync('pnpm prisma:aplicar', { stdio: 'inherit' })
}
