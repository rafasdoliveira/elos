import { entrada, novaSenha } from '@elos/contratos'
import { argon2id, hash } from 'argon2'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { TERMOS_DO_ADMIN } from '../../compartilhado/termos.js'

// Só o primeiro: os outros admins entram por convite (HU #62)
export async function criarPrimeiroAdmin(
  prisma: PrismaService,
  dados: { email: string; senha: string },
  agora = new Date(),
): Promise<void> {
  const { email } = entrada.parse({ email: dados.email, senha: dados.senha })
  const validacao = novaSenha.shape.senha.safeParse(dados.senha)
  if (!validacao.success) throw new Error(validacao.error.issues[0]?.message)

  if ((await prisma.conta.count({ where: { perfil: 'admin' } })) > 0) {
    throw new Error('Já existe um admin. Os próximos entram por convite.')
  }
  await prisma.conta.create({
    data: {
      email,
      senhaHash: await hash(dados.senha, { type: argon2id }),
      perfil: 'admin',
      situacao: 'aprovada',
      emailConfirmadoEm: agora,
      termosAceitosEm: agora,
      versaoDosTermos: TERMOS_DO_ADMIN,
    },
  })
}
