import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail, type MensagemDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). O e-mail é a fronteira: a caixa é falsa e guarda as
// mensagens. Contas fictícias, apagadas antes e depois (SPEC-002)
const DOMINIO = '@auth-e2e.elos.test'
const SENHA = 'senha-bem-longa'

let senhaHash: string
const caixa = new EmailFalso()

// Para os blocos que fazem mais logins que o limite sem testá-lo (o CA-8 tem bloco próprio)
const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

async function criarApp({ comLimite }: { comLimite: boolean }): Promise<INestApplication<App>> {
  let construtor = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EnvioDeEmail)
    .useValue(caixa)
  if (!comLimite)
    construtor = construtor.overrideProvider(ThrottlerStorage).useValue(limiteDesligado)
  const modulo = await construtor.compile()
  const app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  return app
}

async function limpar(app: INestApplication<App>): Promise<void> {
  await app.get(PrismaService).conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
}

async function criarConta(
  app: INestApplication<App>,
  nome: string,
  dados: { situacao?: 'pendente' | 'aprovada' | 'recusada'; confirmado?: boolean } = {},
): Promise<string> {
  const conta = await app.get(PrismaService).conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil: 'empresa',
      situacao: dados.situacao ?? 'aprovada',
      emailConfirmadoEm: dados.confirmado === false ? null : new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
    },
  })
  return conta.id
}

function cookies(resposta: request.Response): Record<string, string> {
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  return Object.fromEntries(
    linhas.map((linha) => {
      const [par = ''] = linha.split(';')
      const separador = par.indexOf('=')
      return [par.slice(0, separador), linha]
    }),
  )
}

function valor(linhaDoCookie: string | undefined): string {
  const [par = ''] = (linhaDoCookie ?? '').split(';')
  return par.slice(par.indexOf('=') + 1)
}

// Reenvio e nova senha respondem sem esperar o envio (ADR-012): o e-mail chega logo depois
async function esperarOEmail(): Promise<MensagemDeEmail> {
  await vi.waitFor(() => expect(caixa.enviados).toHaveLength(1))
  return caixa.enviados[0] as MensagemDeEmail
}

async function esperarOsEnviosTerminarem(): Promise<void> {
  await new Promise((pronto) => setTimeout(pronto, 300))
}

function tokenDoLink(mensagem: MensagemDeEmail | undefined, rota: string): string {
  return new RegExp(`${rota}\\?token=([\\w-]+)`).exec(mensagem?.texto ?? '')?.[1] ?? ''
}

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
})

describe('Entrar e sessão (e2e)', () => {
  let app: INestApplication<App>

  function servidor() {
    return request(app.getHttpServer())
  }

  async function entrar(nome: string, senha = SENHA) {
    return servidor()
      .post('/auth/entrar')
      .send({ email: `${nome}${DOMINIO}`, senha })
  }

  async function renovar(token: string) {
    return servidor().post('/auth/renovar').set('Cookie', `renovacao=${token}`)
  }

  async function pedirLink(rota: string, nome: string) {
    return servidor()
      .post(rota)
      .send({ email: `${nome}${DOMINIO}` })
  }

  beforeAll(async () => {
    app = await criarApp({ comLimite: false })
    await limpar(app)
  })

  beforeEach(() => {
    caixa.limpar()
  })

  afterAll(async () => {
    await limpar(app)
    await app.close()
  })

  it('CA-1 · responde 200 com o perfil e grava os cookies acesso e renovacao', async () => {
    // Arrange
    await criarConta(app, 'ca1')

    // Act
    const resposta = await entrar('ca1')

    // Assert
    const gravados = cookies(resposta)
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ perfil: 'empresa' })
    expect(gravados.acesso).toMatch(
      /Max-Age=900;.*Path=\/api;.*HttpOnly;.*Secure;.*SameSite=Strict/,
    )
    expect(gravados.renovacao).toMatch(
      /Max-Age=604800;.*Path=\/api\/auth;.*HttpOnly;.*Secure;.*SameSite=Strict/,
    )
  })

  it('CA-2 · entra com o e-mail em maiúsculas e com espaços nas pontas', async () => {
    // Arrange
    await criarConta(app, 'ca2')

    // Act
    const resposta = await servidor()
      .post('/auth/entrar')
      .send({ email: `  CA2${DOMINIO.toUpperCase()} `, senha: SENHA })

    // Assert
    expect(resposta.status).toBe(200)
  })

  it('CA-3 · responde 401 com "E-mail ou senha incorretos." e sem cookies à senha errada', async () => {
    // Arrange
    await criarConta(app, 'ca3')

    // Act
    const resposta = await entrar('ca3', 'senha-errada-123')

    // Assert
    expect(resposta.status).toBe(401)
    expect(resposta.body.mensagem).toBe('E-mail ou senha incorretos.')
    expect(resposta.headers['set-cookie']).toBeUndefined()
  })

  it('CA-4 · responde 403 sem cookies à conta com o e-mail não confirmado', async () => {
    // Arrange
    await criarConta(app, 'ca4', { confirmado: false })

    // Act
    const resposta = await entrar('ca4')

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.body.mensagem).toBe(
      'Confirme seu e-mail para entrar. Enviamos o link para o e-mail de acesso.',
    )
    expect(resposta.headers['set-cookie']).toBeUndefined()
  })

  it('CA-7 · responde 400 ao e-mail em formato inválido', async () => {
    // Act
    const resposta = await servidor()
      .post('/auth/entrar')
      .send({ email: 'sem-arroba', senha: SENHA })

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-10 · sem o cookie acesso, a renovação devolve o perfil e um acesso novo', async () => {
    // Arrange
    await criarConta(app, 'ca10')
    const renovacao = valor(cookies(await entrar('ca10')).renovacao)

    // Act
    const resposta = await renovar(renovacao)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ perfil: 'empresa' })
    expect(valor(cookies(resposta).acesso)).not.toBe('')
  })

  it('CA-10 · o acesso devolvido pela renovação abre /auth/sessao', async () => {
    // Arrange
    await criarConta(app, 'ca10b')
    const renovacao = valor(cookies(await entrar('ca10b')).renovacao)
    const acesso = valor(cookies(await renovar(renovacao)).acesso)

    // Act
    const resposta = await servidor().get('/auth/sessao').set('Cookie', `acesso=${acesso}`)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ perfil: 'empresa' })
  })

  it('CA-11 · a renovação grava um token de renovação diferente do anterior', async () => {
    // Arrange
    await criarConta(app, 'ca11')
    const renovacao = valor(cookies(await entrar('ca11')).renovacao)

    // Act
    const resposta = await renovar(renovacao)

    // Assert
    expect(valor(cookies(resposta).renovacao)).not.toBe(renovacao)
  })

  it('CA-12 · o reuso de um token já trocado responde 401', async () => {
    // Arrange
    await criarConta(app, 'ca12')
    const roubado = valor(cookies(await entrar('ca12')).renovacao)
    await renovar(roubado)

    // Act
    const resposta = await renovar(roubado)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-12 · depois do reuso, a renovação de outro aparelho da conta responde 401', async () => {
    // Arrange
    await criarConta(app, 'ca12b')
    const outroAparelho = valor(cookies(await entrar('ca12b')).renovacao)
    const roubado = valor(cookies(await entrar('ca12b')).renovacao)
    await renovar(roubado)
    await renovar(roubado)

    // Act
    const resposta = await renovar(outroAparelho)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-14 · /auth/sessao responde 401 sem o cookie acesso', async () => {
    // Act
    const resposta = await servidor().get('/auth/sessao')

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-15 · sair responde 204 e apaga os dois cookies', async () => {
    // Arrange
    await criarConta(app, 'ca15')
    const acesso = valor(cookies(await entrar('ca15')).acesso)

    // Act
    const resposta = await servidor().post('/auth/sair').set('Cookie', `acesso=${acesso}`)

    // Assert
    const apagados = cookies(resposta)
    expect(resposta.status).toBe(204)
    expect(apagados.acesso).toMatch(/^acesso=;.*Expires=Thu, 01 Jan 1970/)
    expect(apagados.renovacao).toMatch(/^renovacao=;.*Expires=Thu, 01 Jan 1970/)
  })

  it('CA-15 · depois de sair, a renovação de outro aparelho da conta responde 401', async () => {
    // Arrange
    await criarConta(app, 'ca15b')
    const outroAparelho = valor(cookies(await entrar('ca15b')).renovacao)
    const acesso = valor(cookies(await entrar('ca15b')).acesso)
    await servidor().post('/auth/sair').set('Cookie', `acesso=${acesso}`)

    // Act
    const resposta = await renovar(outroAparelho)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-16 · o link de confirmação válido responde 204', async () => {
    // Arrange
    await criarConta(app, 'ca16', { confirmado: false })
    await pedirLink('/auth/reenviar-confirmacao', 'ca16')
    const token = tokenDoLink(await esperarOEmail(), '/confirmar-email')

    // Act
    const resposta = await servidor().post('/auth/confirmar-email').send({ token })

    // Assert
    expect(resposta.status).toBe(204)
  })

  it('CA-16 · depois de confirmar o e-mail, a conta aprovada entra', async () => {
    // Arrange
    await criarConta(app, 'ca16b', { confirmado: false })
    await pedirLink('/auth/reenviar-confirmacao', 'ca16b')
    const token = tokenDoLink(await esperarOEmail(), '/confirmar-email')
    await servidor().post('/auth/confirmar-email').send({ token })

    // Act
    const resposta = await entrar('ca16b')

    // Assert
    expect(resposta.status).toBe(200)
  })

  it('CA-17 · o link de confirmação usado pela segunda vez responde 400', async () => {
    // Arrange
    await criarConta(app, 'ca17', { confirmado: false })
    await pedirLink('/auth/reenviar-confirmacao', 'ca17')
    const token = tokenDoLink(await esperarOEmail(), '/confirmar-email')
    await servidor().post('/auth/confirmar-email').send({ token })

    // Act
    const resposta = await servidor().post('/auth/confirmar-email').send({ token })

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body.mensagem).toBe('Este link expirou ou já foi usado.')
  })

  it('CA-18 · o reenvio para e-mail sem conta responde 202 e não envia nada', async () => {
    // Act
    const resposta = await pedirLink('/auth/reenviar-confirmacao', 'ninguem-ca18')

    // Assert
    await esperarOsEnviosTerminarem()
    expect(resposta.status).toBe(202)
    expect(caixa.enviados).toHaveLength(0)
  })

  it('CA-18 · o reenvio para conta já confirmada responde 202 e não envia nada', async () => {
    // Arrange
    await criarConta(app, 'ca18')

    // Act
    const resposta = await pedirLink('/auth/reenviar-confirmacao', 'ca18')

    // Assert
    await esperarOsEnviosTerminarem()
    expect(resposta.status).toBe(202)
    expect(caixa.enviados).toHaveLength(0)
  })

  it('CA-18 · o reenvio para conta não confirmada responde 202 e envia o link', async () => {
    // Arrange
    await criarConta(app, 'ca18b', { confirmado: false })

    // Act
    const resposta = await pedirLink('/auth/reenviar-confirmacao', 'ca18b')

    // Assert
    expect(resposta.status).toBe(202)
    expect(tokenDoLink(await esperarOEmail(), '/confirmar-email')).not.toBe('')
  })

  it('CA-19 · o pedido de nova senha responde igual para e-mail com e sem conta', async () => {
    // Arrange
    await criarConta(app, 'ca19')
    const semConta = await pedirLink('/auth/recuperar-senha', 'ninguem-ca19')

    // Act
    const comConta = await pedirLink('/auth/recuperar-senha', 'ca19')

    // Assert
    expect(comConta.status).toBe(202)
    expect(semConta.status).toBe(202)
    expect(comConta.body).toEqual(semConta.body)
    expect(tokenDoLink(await esperarOEmail(), '/nova-senha')).not.toBe('')
  })

  it('CA-20 · o link de nova senha válido responde 204', async () => {
    // Arrange
    await criarConta(app, 'ca20')
    await pedirLink('/auth/recuperar-senha', 'ca20')
    const token = tokenDoLink(await esperarOEmail(), '/nova-senha')

    // Act
    const resposta = await servidor()
      .post('/auth/nova-senha')
      .send({ token, senha: 'outra-senha-longa' })

    // Assert
    expect(resposta.status).toBe(204)
  })

  it('CA-20 · depois da troca, a nova senha entra', async () => {
    // Arrange
    await criarConta(app, 'ca20b')
    await pedirLink('/auth/recuperar-senha', 'ca20b')
    const token = tokenDoLink(await esperarOEmail(), '/nova-senha')
    await servidor().post('/auth/nova-senha').send({ token, senha: 'outra-senha-longa' })

    // Act
    const resposta = await entrar('ca20b', 'outra-senha-longa')

    // Assert
    expect(resposta.status).toBe(200)
  })

  it('CA-20 · depois da troca, a renovação de antes responde 401', async () => {
    // Arrange
    await criarConta(app, 'ca20c')
    const renovacao = valor(cookies(await entrar('ca20c')).renovacao)
    await pedirLink('/auth/recuperar-senha', 'ca20c')
    const token = tokenDoLink(await esperarOEmail(), '/nova-senha')
    await servidor().post('/auth/nova-senha').send({ token, senha: 'outra-senha-longa' })

    // Act
    const resposta = await renovar(renovacao)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-22 · a api recusa a senha nova com menos de 10 caracteres com 400', async () => {
    // Act
    const resposta = await servidor()
      .post('/auth/nova-senha')
      .send({ token: 'qualquer', senha: 'curta' })

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-27 · recusa com 403 o POST com Origin de outro site, sem executar a ação', async () => {
    // Arrange
    await criarConta(app, 'ca27')

    // Act
    const resposta = await servidor()
      .post('/auth/entrar')
      .set('Origin', 'https://outro-site.exemplo')
      .send({ email: `ca27${DOMINIO}`, senha: SENHA })

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.headers['set-cookie']).toBeUndefined()
  })
})

// App próprio, com o limite de verdade: o contador fica em memória e é por app
describe('Limites de tentativas (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    app = await criarApp({ comLimite: true })
    await criarConta(app, 'ca24-limite')
  })

  afterAll(async () => {
    await limpar(app)
    await app.close()
  })

  it('CA-8 · responde 429 à 11.ª tentativa de entrar do mesmo IP em 15 minutos', async () => {
    // Arrange
    for (let i = 0; i < 10; i++) {
      await request(app.getHttpServer())
        .post('/auth/entrar')
        .send({ email: `ninguem-ca8${DOMINIO}`, senha: SENHA })
    }

    // Act
    const resposta = await request(app.getHttpServer())
      .post('/auth/entrar')
      .send({ email: `ninguem-ca8${DOMINIO}`, senha: SENHA })

    // Assert
    expect(resposta.status).toBe(429)
    expect(resposta.body.mensagem).toBe('Muitas tentativas. Tente de novo em alguns minutos.')
  })

  it('CA-24 · reenvios e pedidos de nova senha somam: o sexto da hora responde 429 sem enviar e-mail', async () => {
    // Arrange
    const email = { email: `ca24-limite${DOMINIO}` }
    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer()).post('/auth/recuperar-senha').send(email)
    }
    for (let i = 0; i < 2; i++) {
      await request(app.getHttpServer()).post('/auth/reenviar-confirmacao').send(email)
    }
    await esperarOsEnviosTerminarem()
    caixa.limpar()

    // Act
    const resposta = await request(app.getHttpServer()).post('/auth/recuperar-senha').send(email)

    // Assert
    await esperarOsEnviosTerminarem()
    expect(resposta.status).toBe(429)
    expect(caixa.enviados).toHaveLength(0)
  })
})
