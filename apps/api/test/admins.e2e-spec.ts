import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { argon2id, hash, verify } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas e convites fictícios, apagados antes de cada
// teste e no fim (SPEC-009)
const DOMINIO = '@admins-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const UMA_HORA = 60 * 60 * 1000
const CONVITE_INVALIDO = 'Este convite expirou ou já foi usado. Peça um novo a quem convidou você.'

// Para os blocos que fazem mais tentativas que o limite sem testá-lo (o CA-9 tem bloco próprio)
const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

const caixa = new EmailFalso()
let senhaHash: string
let app: INestApplication<App>
let prisma: PrismaService

async function criarApp({ comLimite }: { comLimite: boolean }): Promise<INestApplication<App>> {
  let construtor = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EnvioDeEmail)
    .useValue(caixa)
  if (!comLimite) {
    construtor = construtor.overrideProvider(ThrottlerStorage).useValue(limiteDesligado)
  }
  const modulo = await construtor.compile()
  const criado = modulo.createNestApplication<INestApplication<App>>()
  await criado.init()
  return criado
}

async function limpar(alvo: INestApplication<App>): Promise<void> {
  const banco = alvo.get(PrismaService)
  await banco.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await banco.conviteDeAdmin.deleteMany({ where: { email: { endsWith: DOMINIO } } })
}

function servidor() {
  return request(app.getHttpServer())
}

async function conta(
  nome: string,
  perfil: 'admin' | 'empresa' | 'instituicao' = 'admin',
  situacao: 'aprovada' | 'desativada' = 'aprovada',
): Promise<string> {
  const { id } = await prisma.conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil,
      situacao,
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
    },
    select: { id: true },
  })
  return id
}

function linhasDosCookies(resposta: request.Response): string[] {
  return ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
}

function cookie(resposta: request.Response, nome: string): string {
  const linha = linhasDosCookies(resposta).find((l) => l.startsWith(`${nome}=`)) ?? ''
  return linha.split(';')[0] ?? ''
}

function entrar(nome: string) {
  return servidor()
    .post('/auth/entrar')
    .send({ email: `${nome}${DOMINIO}`, senha: SENHA })
}

// O cookie acesso tem Path=/api, que o supertest não manda para /admins: vai no cabeçalho
async function sessaoDe(nome: string): Promise<string> {
  return cookie(await entrar(nome), 'acesso')
}

function convidar(email: string, sessao: string) {
  return servidor().post('/admins/convites').set('Cookie', sessao).send({ email })
}

function tokenDoUltimoConvite(): string {
  const texto = caixa.enviados.at(-1)?.texto ?? ''
  return /convite\?token=([\w-]+)/.exec(texto)?.[1] ?? ''
}

function aceitar(token: string, senha = 'senha-nova-do-admin') {
  return servidor().post('/auth/aceitar-convite').send({ token, senha })
}

function desativar(id: string, sessao: string) {
  return servidor().post(`/admins/${id}/desativacao`).set('Cookie', sessao)
}

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
  app = await criarApp({ comLimite: false })
  prisma = app.get(PrismaService)
})

beforeEach(async () => {
  await limpar(app)
  caixa.limpar()
})

afterAll(async () => {
  await limpar(app)
  await app.close()
})

describe('Convidar (e2e)', () => {
  it('CA-2 · convida pelo e-mail, com o link de 72 horas, e devolve o convite pendente', async () => {
    // Arrange
    await conta('admin')
    const sessao = await sessaoDe('admin')
    const antes = Date.now()

    // Act
    const resposta = await convidar(`nova${DOMINIO}`, sessao)

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toMatchObject({
      email: `nova${DOMINIO}`,
      situacao: 'convite-pendente',
      voce: false,
    })
    expect(caixa.enviados).toEqual([
      expect.objectContaining({
        para: `nova${DOMINIO}`,
        assunto: 'Convite para administrar o Elos',
        texto: expect.stringMatching(/\/convite\?token=[\w-]+/),
      }),
    ])
    const convite = await prisma.conviteDeAdmin.findFirst({ where: { email: `nova${DOMINIO}` } })
    expect(convite?.expiraEm.getTime()).toBeGreaterThanOrEqual(antes + 72 * UMA_HORA)
    expect(convite?.expiraEm.getTime()).toBeLessThanOrEqual(Date.now() + 72 * UMA_HORA)
  })

  it.each(['empresa', 'instituicao', 'admin'] as const)(
    'CA-3 · recusa com 409 o e-mail que já tem conta de %s',
    async (perfil) => {
      // Arrange
      await conta('admin')
      await conta('existente', perfil)
      const sessao = await sessaoDe('admin')

      // Act
      const resposta = await convidar(`existente${DOMINIO}`, sessao)

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({ mensagem: 'Este e-mail já tem conta no Elos.' })
      expect(caixa.enviados).toHaveLength(0)
    },
  )

  it('CA-4 · o convite de novo invalida o link anterior', async () => {
    // Arrange
    await conta('admin')
    const sessao = await sessaoDe('admin')
    await convidar(`nova${DOMINIO}`, sessao)
    const primeiro = tokenDoUltimoConvite()
    await convidar(`nova${DOMINIO}`, sessao)

    // Act
    const resposta = await aceitar(primeiro)

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: CONVITE_INVALIDO })
  })

  it('CA-4 · dois convites ao mesmo tempo para o mesmo e-mail deixam um só pendente', async () => {
    // Arrange
    await conta('admin')
    const sessao = await sessaoDe('admin')

    // Act
    await Promise.all([convidar(`nova${DOMINIO}`, sessao), convidar(`nova${DOMINIO}`, sessao)])

    // Assert
    expect(
      await prisma.conviteDeAdmin.count({
        where: { email: `nova${DOMINIO}`, usadoEm: null, substituidoEm: null },
      }),
    ).toBe(1)
  })

  it('CA-4 · o link do convite novo vale', async () => {
    // Arrange
    await conta('admin')
    const sessao = await sessaoDe('admin')
    await convidar(`nova${DOMINIO}`, sessao)
    await convidar(`nova${DOMINIO}`, sessao)

    // Act
    const resposta = await aceitar(tokenDoUltimoConvite())

    // Assert
    expect(resposta.status).toBe(204)
  })

  it.each(['', 'nova-admin.exemplo'])('CA-5 · recusa o e-mail "%s" com 400', async (email) => {
    // Arrange
    await conta('admin')
    const sessao = await sessaoDe('admin')

    // Act
    const resposta = await convidar(email, sessao)

    // Assert
    expect(resposta.status).toBe(400)
    expect(caixa.enviados).toHaveLength(0)
  })
})

describe('Aceitar o convite (e2e)', () => {
  it('CA-6 · cria a conta de admin aprovada, com o e-mail confirmado e a senha em argon2id', async () => {
    // Arrange
    await conta('admin')
    await convidar(`nova${DOMINIO}`, await sessaoDe('admin'))

    // Act
    const resposta = await aceitar(tokenDoUltimoConvite(), 'senha-nova-do-admin')

    // Assert
    expect(resposta.status).toBe(204)
    const criada = await prisma.conta.findUnique({ where: { email: `nova${DOMINIO}` } })
    expect(criada).toMatchObject({ perfil: 'admin', situacao: 'aprovada' })
    expect(criada?.emailConfirmadoEm).not.toBeNull()
    expect(criada?.senhaHash.startsWith('$argon2id$')).toBe(true)
    expect(await verify(criada?.senhaHash ?? '', 'senha-nova-do-admin')).toBe(true)
    const convite = await prisma.conviteDeAdmin.findFirst({ where: { email: `nova${DOMINIO}` } })
    expect(convite?.usadoEm).not.toBeNull()
  })

  it('CA-7 · o convite vencido responde 400 sem criar a conta', async () => {
    // Arrange
    await conta('admin')
    await convidar(`nova${DOMINIO}`, await sessaoDe('admin'))
    await prisma.conviteDeAdmin.updateMany({
      where: { email: `nova${DOMINIO}` },
      data: { expiraEm: new Date(Date.now() - 1000) },
    })

    // Act
    const resposta = await aceitar(tokenDoUltimoConvite())

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: CONVITE_INVALIDO })
    expect(await prisma.conta.count({ where: { email: `nova${DOMINIO}` } })).toBe(0)
  })

  it('CA-7 · o convite já usado responde 400', async () => {
    // Arrange
    await conta('admin')
    await convidar(`nova${DOMINIO}`, await sessaoDe('admin'))
    const token = tokenDoUltimoConvite()
    await aceitar(token)

    // Act
    const resposta = await aceitar(token)

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: CONVITE_INVALIDO })
  })

  it('CA-7 · o token desconhecido responde 400', async () => {
    // Act
    const resposta = await aceitar('token-que-ninguem-recebeu')

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: CONVITE_INVALIDO })
  })

  it('CA-3 · o aceite do e-mail que ganhou conta depois do convite responde 409', async () => {
    // Arrange
    await conta('admin')
    await convidar(`nova${DOMINIO}`, await sessaoDe('admin'))
    await conta('nova', 'empresa')

    // Act
    const resposta = await aceitar(tokenDoUltimoConvite())

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Este e-mail já tem conta no Elos.' })
  })

  it('CA-8 · recusa a senha curta com 400', async () => {
    // Arrange
    await conta('admin')
    await convidar(`nova${DOMINIO}`, await sessaoDe('admin'))

    // Act
    const resposta = await aceitar(tokenDoUltimoConvite(), 'curta')

    // Assert
    expect(resposta.status).toBe(400)
    expect(await prisma.conta.count({ where: { email: `nova${DOMINIO}` } })).toBe(0)
  })
})

describe('Ver e desativar (e2e)', () => {
  it('CA-10 · lista os ativos, os desativados e os convites pendentes, com a própria conta', async () => {
    // Arrange
    const eu = await conta('admin')
    const outro = await conta('outro')
    const antigo = await conta('antigo', 'admin', 'desativada')
    const sessao = await sessaoDe('admin')
    await convidar(`nova${DOMINIO}`, sessao)

    // Act
    const resposta = await servidor().get('/admins').set('Cookie', sessao)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual(
      expect.arrayContaining([
        { id: eu, email: `admin${DOMINIO}`, situacao: 'ativo', voce: true },
        { id: outro, email: `outro${DOMINIO}`, situacao: 'ativo', voce: false },
        { id: antigo, email: `antigo${DOMINIO}`, situacao: 'desativado', voce: false },
        expect.objectContaining({ email: `nova${DOMINIO}`, situacao: 'convite-pendente' }),
      ]),
    )
  })

  it('CA-10 · o convite já aceito não aparece como pendente', async () => {
    // Arrange
    await conta('admin')
    const sessao = await sessaoDe('admin')
    await convidar(`nova${DOMINIO}`, sessao)
    await aceitar(tokenDoUltimoConvite())

    // Act
    const resposta = await servidor().get('/admins').set('Cookie', sessao)

    // Assert
    const daNova = (resposta.body as { email: string; situacao: string }[]).filter(
      ({ email }) => email === `nova${DOMINIO}`,
    )
    expect(daNova).toEqual([expect.objectContaining({ situacao: 'ativo' })])
  })

  it('CA-11 · desativa o outro admin, grava quem e quando, e revoga as renovações dele', async () => {
    // Arrange
    const eu = await conta('admin')
    const outro = await conta('outro')
    await entrar('outro')
    const sessao = await sessaoDe('admin')

    // Act
    const resposta = await desativar(outro, sessao)

    // Assert
    expect(resposta.status).toBe(204)
    const desativada = await prisma.conta.findUnique({ where: { id: outro } })
    expect(desativada).toMatchObject({ situacao: 'desativada', desativadaPor: eu })
    expect(desativada?.desativadaEm).not.toBeNull()
    expect(
      await prisma.tokenDeRenovacao.count({ where: { contaId: outro, revogadoEm: null } }),
    ).toBe(0)
    expect(
      await prisma.tokenDeRenovacao.count({ where: { contaId: outro, revogadoEm: { not: null } } }),
    ).toBeGreaterThan(0)
  })

  it('CA-11 · o admin desativado, com o acesso ainda válido, não convida', async () => {
    // Arrange
    const outro = await conta('outro')
    const sessaoDoOutro = await sessaoDe('outro')
    await conta('admin')
    await desativar(outro, await sessaoDe('admin'))

    // Act
    const resposta = await convidar(`nova${DOMINIO}`, sessaoDoOutro)

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.body).toMatchObject({ mensagem: 'Esta conta foi desativada.' })
    expect(caixa.enviados).toHaveLength(0)
  })

  it('CA-11 · o admin desativado, com o acesso ainda válido, não desativa quem o desativou', async () => {
    // Arrange
    const outro = await conta('outro')
    const sessaoDoOutro = await sessaoDe('outro')
    const eu = await conta('admin')
    await desativar(outro, await sessaoDe('admin'))

    // Act
    const resposta = await desativar(eu, sessaoDoOutro)

    // Assert
    expect(resposta.status).toBe(403)
    expect(await prisma.conta.findUnique({ where: { id: eu } })).toMatchObject({
      situacao: 'aprovada',
    })
  })

  it('CA-11 · os convites pendentes do admin desativado deixam de valer', async () => {
    // Arrange
    const outro = await conta('outro')
    await convidar(`nova${DOMINIO}`, await sessaoDe('outro'))
    const token = tokenDoUltimoConvite()
    await conta('admin')
    await desativar(outro, await sessaoDe('admin'))

    // Act
    const resposta = await aceitar(token)

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: CONVITE_INVALIDO })
  })

  it('CA-11 · dois admins que se desativam ao mesmo tempo deixam um ativo', async () => {
    // Arrange
    const eu = await conta('admin')
    const outro = await conta('outro')
    const [minha, dele] = [await sessaoDe('admin'), await sessaoDe('outro')]

    // Act
    await Promise.all([desativar(outro, minha), desativar(eu, dele)])

    // Assert
    expect(
      await prisma.conta.count({ where: { id: { in: [eu, outro] }, situacao: 'aprovada' } }),
    ).toBe(1)
  })

  it('CA-12 · o admin desativado não entra: 403 sem cookies', async () => {
    // Arrange
    await conta('antigo', 'admin', 'desativada')

    // Act
    const resposta = await entrar('antigo')

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.body).toMatchObject({ mensagem: 'Esta conta foi desativada.' })
    expect(linhasDosCookies(resposta)).toHaveLength(0)
  })

  it('CA-13 · a sessão aberta do admin desativado não se renova', async () => {
    // Arrange
    const outro = await conta('outro')
    const renovacao = cookie(await entrar('outro'), 'renovacao')
    await conta('admin')
    await desativar(outro, await sessaoDe('admin'))

    // Act
    const resposta = await servidor().post('/auth/renovar').set('Cookie', renovacao)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-14 · desativar a própria conta responde 409', async () => {
    // Arrange
    const eu = await conta('admin')
    const sessao = await sessaoDe('admin')

    // Act
    const resposta = await desativar(eu, sessao)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Você não pode desativar a própria conta.' })
    expect(await prisma.conta.findUnique({ where: { id: eu } })).toMatchObject({
      situacao: 'aprovada',
    })
  })

  it('CA-15 · desativar o já desativado responde 409', async () => {
    // Arrange
    await conta('admin')
    const antigo = await conta('antigo', 'admin', 'desativada')

    // Act
    const resposta = await desativar(antigo, await sessaoDe('admin'))

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Este administrador já está desativado.' })
  })

  it.each([
    ['de doador', async () => conta('doador', 'empresa')],
    ['que não existe', () => Promise.resolve(crypto.randomUUID())],
    ['fora do formato', () => Promise.resolve('nao-e-um-id')],
  ])('CA-15 · o id %s responde 404', async (_caso, idDo) => {
    // Arrange
    await conta('admin')
    const id = await idDo()

    // Act
    const resposta = await desativar(id, await sessaoDe('admin'))

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Administrador não encontrado.' })
  })
})

describe('Acesso (e2e)', () => {
  const ROTAS = [
    ['GET /admins', (sessao: string) => servidor().get('/admins').set('Cookie', sessao)],
    ['POST /admins/convites', (sessao: string) => convidar(`nova${DOMINIO}`, sessao)],
    ['desativação', (sessao: string) => desativar(crypto.randomUUID(), sessao)],
  ] as const

  it.each(
    (['empresa', 'instituicao'] as const).flatMap((perfil) =>
      ROTAS.map(([rota, chamar]) => [perfil, rota, chamar] as const),
    ),
  )('CA-16 · a sessão de %s recebe 403 em %s', async (perfil, _rota, chamar) => {
    // Arrange
    await conta('outra', perfil)
    const sessao = await sessaoDe('outra')

    // Act
    const resposta = await chamar(sessao)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it.each(ROTAS)('CA-16 · sem sessão, %s recebe 401', async (_rota, chamar) => {
    // Act
    const resposta = await chamar('')

    // Assert
    expect(resposta.status).toBe(401)
  })
})

describe('Limite do aceite (e2e)', () => {
  let comLimite: INestApplication<App>

  beforeAll(async () => {
    comLimite = await criarApp({ comLimite: true })
  })

  afterAll(async () => {
    await comLimite.close()
  })

  it('CA-9 · a sexta tentativa do mesmo IP na hora responde 429', async () => {
    // Arrange
    for (let i = 0; i < 5; i++) {
      await request(comLimite.getHttpServer())
        .post('/auth/aceitar-convite')
        .send({ token: `token-${i}`, senha: 'senha-qualquer' })
    }

    // Act
    const resposta = await request(comLimite.getHttpServer())
      .post('/auth/aceitar-convite')
      .send({ token: 'token-6', senha: 'senha-qualquer' })

    // Assert
    expect(resposta.status).toBe(429)
    expect(resposta.body).toMatchObject({
      mensagem: 'Muitas tentativas. Tente de novo em alguns minutos.',
    })
  })
})
