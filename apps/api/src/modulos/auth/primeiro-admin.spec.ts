import { verify } from 'argon2'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { criarPrimeiroAdmin } from './primeiro-admin.js'

const AGORA = new Date('2026-12-08T15:00:00.000Z')

function montar(adminsExistentes = 0) {
  const prisma = {
    conta: {
      count: vi.fn().mockResolvedValue(adminsExistentes),
      create: vi.fn().mockResolvedValue({ id: 'admin-1' }),
    },
  }
  return { prisma, banco: prisma as unknown as PrismaService }
}

describe('criarPrimeiroAdmin', () => {
  it('CA-25 · cria a conta admin aprovada, com e-mail confirmado e senha em argon2id', async () => {
    // Arrange
    const { prisma, banco } = montar()

    // Act
    await criarPrimeiroAdmin(
      banco,
      { email: ' Admin@Exemplo.com ', senha: 'senha-do-admin' },
      AGORA,
    )

    // Assert
    const dados = prisma.conta.create.mock.calls[0]?.[0].data
    expect(dados).toMatchObject({
      email: 'admin@exemplo.com',
      perfil: 'admin',
      situacao: 'aprovada',
      emailConfirmadoEm: AGORA,
    })
    expect(await verify(dados.senhaHash, 'senha-do-admin')).toBe(true)
  })

  it('CA-25 · termina com erro e não cria nada quando já existe um admin', async () => {
    // Arrange
    const { prisma, banco } = montar(1)

    // Act
    const resultado = criarPrimeiroAdmin(
      banco,
      { email: 'admin@exemplo.com', senha: 'senha-do-admin' },
      AGORA,
    )

    // Assert
    await expect(resultado).rejects.toThrow('Já existe um admin. Os próximos entram por convite.')
    expect(prisma.conta.create).not.toHaveBeenCalled()
  })

  it('CA-25 · recusa a senha com menos de 10 caracteres', async () => {
    // Arrange
    const { prisma, banco } = montar()

    // Act
    const resultado = criarPrimeiroAdmin(
      banco,
      { email: 'admin@exemplo.com', senha: 'curta' },
      AGORA,
    )

    // Assert
    await expect(resultado).rejects.toThrow('A senha precisa ter pelo menos 10 caracteres.')
    expect(prisma.conta.create).not.toHaveBeenCalled()
  })
})
