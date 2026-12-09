import type { PrismaService } from './prisma.service.js'

export type Transacao = Parameters<Parameters<PrismaService['$transaction']>[0]>[0]

// Trava da transação no PostgreSQL, solta no commit ou no rollback: duas transações com a mesma
// chave passam uma de cada vez
export async function travar(tx: Transacao, chave: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${chave}))`
}
