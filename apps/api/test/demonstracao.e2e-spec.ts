import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { DOMINIO_DA_DEMONSTRACAO } from '../src/demonstracao/protecao.js'
import { semear } from '../src/demonstracao/semear.js'
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'

// Precisa do PostgreSQL no ar (pnpm banco). Grava os dados de demonstração pelos serviços reais e
// apaga tudo no fim: a rodada dos outros e2e olha o banco inteiro (#213)
const DA_DEMONSTRACAO = { email: { endsWith: DOMINIO_DA_DEMONSTRACAO } }

let app: INestApplication
let prisma: PrismaService

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EnvioDeEmail)
    .useValue(new EmailFalso())
    .overrideProvider(RodadaDaConexao)
    .useValue({})
    .compile()
  app = modulo.createNestApplication()
  await app.init()
  prisma = app.get(PrismaService)
}, 60_000)

afterAll(async () => {
  await prisma.conta.deleteMany({ where: DA_DEMONSTRACAO })
  await app.close()
})

async function contar() {
  const daDemonstracao = { oferta: { doador: { conta: DA_DEMONSTRACAO } } }
  const [contas, ofertas, propostas, porSituacao, retiradas, entregues, mensagens, atendidas] =
    await Promise.all([
      prisma.conta.count({ where: DA_DEMONSTRACAO }),
      prisma.oferta.count({ where: { doador: { conta: DA_DEMONSTRACAO } } }),
      prisma.proposta.count({ where: daDemonstracao }),
      prisma.proposta.groupBy({
        by: ['situacao'],
        where: daDemonstracao,
        _count: true,
        orderBy: { situacao: 'asc' },
      }),
      prisma.proposta.count({ where: { ...daDemonstracao, retiradaEm: { not: null } } }),
      prisma.proposta.count({ where: { ...daDemonstracao, entregueEm: { not: null } } }),
      prisma.mensagem.count({ where: { proposta: daDemonstracao } }),
      prisma.necessidade.count({
        where: { situacao: 'atendida', instituicao: { conta: DA_DEMONSTRACAO } },
      }),
    ])
  return { contas, ofertas, propostas, porSituacao, retiradas, entregues, mensagens, atendidas }
}

describe('dados de demonstração', () => {
  it('grava os estados do roteiro e, rodando de novo, recria o mesmo conjunto', async () => {
    // Arrange
    await semear(app, 'senha-bem-longa')
    const primeira = await contar()

    // Act
    await semear(app, 'senha-bem-longa')

    // Assert
    expect(await contar()).toEqual(primeira)
    expect(primeira).toMatchObject({
      contas: 11,
      ofertas: 17,
      propostas: 15,
      porSituacao: [
        { situacao: 'pendente', _count: 2 },
        { situacao: 'aceita', _count: 13 },
      ],
      mensagens: 3,
    })
    expect(primeira.retiradas + primeira.entregues).toBe(11)
    expect(primeira.atendidas).toBeGreaterThanOrEqual(1)
  }, 120_000)
})
