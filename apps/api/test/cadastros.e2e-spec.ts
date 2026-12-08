import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). O e-mail é a fronteira: a caixa é falsa. Contas
// fictícias, apagadas antes e depois (SPEC-003)
const DOMINIO = '@cadastros-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const MOTIVO = 'CNPJ não pertence a um estabelecimento comercial'
const ID_INEXISTENTE = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

// Os testes fazem mais logins que o limite do /auth/entrar, que tem teste próprio na SPEC-002
const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

let app: INestApplication<App>
let prisma: PrismaService
let senhaHash: string
let cnpjs = 0
const caixa = new EmailFalso()

function servidor() {
  return request(app.getHttpServer())
}

// CNPJ fictício com os dígitos verificadores certos, um por conta, para o índice único
function novoCnpj(): string {
  cnpjs += 1
  const base = `9${String(cnpjs).padStart(7, '0')}0001`
  const digito = (parcial: string, pesos: number[]) => {
    const resto = parcial.split('').reduce((t, c, i) => t + Number(c) * (pesos[i] ?? 0), 0) % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const pesos = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const primeiro = digito(base, pesos)
  return `${base}${primeiro}${digito(base + primeiro, [6, ...pesos])}`
}

async function criarDoador(
  nome: string,
  dados: {
    situacao?: 'pendente' | 'aprovada' | 'recusada'
    confirmado?: boolean
    consulta?: 'feita' | 'pendente'
    criadaEm?: Date
  } = {},
): Promise<string> {
  const consulta = dados.consulta ?? 'feita'
  const conta = await prisma.conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil: 'empresa',
      situacao: dados.situacao ?? 'pendente',
      emailConfirmadoEm: dados.confirmado === false ? null : new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
      criadaEm: dados.criadaEm ?? new Date(),
      doador: {
        create: {
          cnpj: novoCnpj(),
          razaoSocial: `${nome.toUpperCase()} EXEMPLO LTDA`,
          responsavel: 'Maria Exemplo',
          endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
          cep: '60000000',
          consulta,
          situacaoCadastral: consulta === 'feita' ? 'ATIVA' : null,
          consultadoEm: consulta === 'feita' ? new Date() : null,
          proximaTentativa: consulta === 'pendente' ? new Date(Date.now() + 30 * 60 * 1000) : null,
        },
      },
    },
  })
  return conta.id
}

async function criarAdmin(nome: string): Promise<string> {
  const conta = await prisma.conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil: 'admin',
      situacao: 'aprovada',
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
    },
  })
  return conta.id
}

function entrar(nome: string) {
  return servidor()
    .post('/auth/entrar')
    .send({ email: `${nome}${DOMINIO}`, senha: SENHA })
}

// O cookie acesso tem Path=/api, que o supertest não manda para /cadastros: vai no cabeçalho
async function sessaoDe(nome: string): Promise<string> {
  const resposta = await entrar(nome)
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  const acesso = linhas.find((linha) => linha.startsWith('acesso=')) ?? ''
  return acesso.split(';')[0] ?? ''
}

let cookieDoAdmin: string
let idDoAdmin: string

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EnvioDeEmail)
    .useValue(caixa)
    .overrideProvider(ThrottlerStorage)
    .useValue(limiteDesligado)
    .compile()
  app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  prisma = app.get(PrismaService)
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  idDoAdmin = await criarAdmin('admin')
  cookieDoAdmin = await sessaoDe('admin')
})

beforeEach(() => {
  caixa.limpar()
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Fila de cadastros (e2e)', () => {
  it('CA-1 · lista os pendentes com e-mail confirmado, do mais antigo para o mais novo', async () => {
    // Arrange
    const novo = await criarDoador('ca1-novo', { criadaEm: new Date('2026-12-08T13:00:00Z') })
    const antigo = await criarDoador('ca1-antigo', { criadaEm: new Date('2026-12-08T12:00:00Z') })

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDoAdmin)

    // Assert
    const ids = (resposta.body as { id: string }[]).map(({ id }) => id)
    expect(resposta.status).toBe(200)
    expect(ids.indexOf(antigo)).toBeGreaterThanOrEqual(0)
    expect(ids.indexOf(antigo)).toBeLessThan(ids.indexOf(novo))
  })

  it('CA-2 · deixa de fora o cadastro com o e-mail não confirmado', async () => {
    // Arrange
    const id = await criarDoador('ca2', { confirmado: false })

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDoAdmin)

    // Assert
    expect((resposta.body as { id: string }[]).map((c) => c.id)).not.toContain(id)
  })

  it('CA-3 · deixa de fora os cadastros aprovados, os recusados e as contas de admin', async () => {
    // Arrange
    const aprovado = await criarDoador('ca3-aprovado', { situacao: 'aprovada' })
    const recusado = await criarDoador('ca3-recusado', { situacao: 'recusada' })

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDoAdmin)

    // Assert
    const ids = (resposta.body as { id: string }[]).map((c) => c.id)
    expect(ids).not.toContain(aprovado)
    expect(ids).not.toContain(recusado)
    expect(ids).not.toContain(idDoAdmin)
  })
})

describe('Decisão sobre o cadastro (e2e)', () => {
  it('CA-6 · aprovar responde 204 e grava a decisão com o admin', async () => {
    // Arrange
    const id = await criarDoador('ca6')

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/aprovacao`)
      .set('Cookie', cookieDoAdmin)

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(204)
    expect(conta).toMatchObject({ situacao: 'aprovada', decididaPor: idDoAdmin })
    expect(conta.decididaEm).toBeInstanceOf(Date)
  })

  it('CA-8 · depois da aprovação, a pessoa entra', async () => {
    // Arrange
    const id = await criarDoador('ca8')
    await servidor().post(`/cadastros/${id}/aprovacao`).set('Cookie', cookieDoAdmin)

    // Act
    const resposta = await entrar('ca8')

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ perfil: 'empresa' })
  })

  it('CA-9 · aprovar com a consulta pendente responde 409 e a conta continua pendente', async () => {
    // Arrange
    const id = await criarDoador('ca9', { consulta: 'pendente' })

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/aprovacao`)
      .set('Cookie', cookieDoAdmin)

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'A consulta do CNPJ ainda não foi feita. Aprove depois dela.',
    })
    expect(conta.situacao).toBe('pendente')
  })

  it('CA-10 · recusar responde 204 e grava o motivo e o admin', async () => {
    // Arrange
    const id = await criarDoador('ca10', { consulta: 'pendente' })

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/recusa`)
      .set('Cookie', cookieDoAdmin)
      .send({ motivo: MOTIVO })

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(204)
    expect(conta).toMatchObject({
      situacao: 'recusada',
      motivoDaRecusa: MOTIVO,
      decididaPor: idDoAdmin,
    })
  })

  it('CA-11 · recusar com o motivo vazio responde 400 e não muda a conta', async () => {
    // Arrange
    const id = await criarDoador('ca11')

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/recusa`)
      .set('Cookie', cookieDoAdmin)
      .send({ motivo: '   ' })

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(400)
    expect(conta.situacao).toBe('pendente')
  })

  it('CA-11 · recusar com o motivo acima de 500 caracteres responde 400', async () => {
    // Arrange
    const id = await criarDoador('ca11-longo')

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/recusa`)
      .set('Cookie', cookieDoAdmin)
      .send({ motivo: 'a'.repeat(501) })

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(400)
    expect(conta.situacao).toBe('pendente')
  })

  it('CA-13 · depois da recusa, entrar mostra o motivo', async () => {
    // Arrange
    const id = await criarDoador('ca13')
    await servidor()
      .post(`/cadastros/${id}/recusa`)
      .set('Cookie', cookieDoAdmin)
      .send({ motivo: MOTIVO })

    // Act
    const resposta = await entrar('ca13')

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.body).toMatchObject({
      mensagem: `Seu cadastro não foi aprovado. Motivo: ${MOTIVO}`,
    })
  })

  it('CA-16 · decidir um cadastro já analisado responde 409 e mantém a decisão', async () => {
    // Arrange
    const id = await criarDoador('ca16')
    await servidor().post(`/cadastros/${id}/aprovacao`).set('Cookie', cookieDoAdmin)
    caixa.limpar()

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/recusa`)
      .set('Cookie', cookieDoAdmin)
      .send({ motivo: MOTIVO })

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Este cadastro já foi analisado.' })
    expect(conta.situacao).toBe('aprovada')
    expect(caixa.enviados).toHaveLength(0)
  })

  it('CA-17 · id que não é de cadastro de doador responde 404', async () => {
    // Act
    const resposta = await servidor()
      .get(`/cadastros/${ID_INEXISTENTE}`)
      .set('Cookie', cookieDoAdmin)

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Cadastro não encontrado.' })
  })

  it.each(['aprovacao', 'recusa'])(
    'CA-17 · decidir (%s) um id inexistente responde 404',
    async (decisao) => {
      // Act
      const resposta = await servidor()
        .post(`/cadastros/${ID_INEXISTENTE}/${decisao}`)
        .set('Cookie', cookieDoAdmin)
        .send({ motivo: MOTIVO })

      // Assert
      expect(resposta.status).toBe(404)
      expect(resposta.body).toMatchObject({ mensagem: 'Cadastro não encontrado.' })
    },
  )

  it('aprovar pelo id um cadastro com o e-mail não confirmado responde 404', async () => {
    // Arrange
    const id = await criarDoador('sem-confirmar', { confirmado: false })

    // Act
    const resposta = await servidor()
      .post(`/cadastros/${id}/aprovacao`)
      .set('Cookie', cookieDoAdmin)

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(404)
    expect(conta.situacao).toBe('pendente')
  })

  it('CA-17 · o id de uma conta de admin responde 404', async () => {
    // Act
    const resposta = await servidor().get(`/cadastros/${idDoAdmin}`).set('Cookie', cookieDoAdmin)

    // Assert
    expect(resposta.status).toBe(404)
  })
})

describe('Permissões (e2e)', () => {
  it.each([
    ['get', '/cadastros/pendentes'],
    ['get', `/cadastros/${ID_INEXISTENTE}`],
    ['post', `/cadastros/${ID_INEXISTENTE}/aprovacao`],
    ['post', `/cadastros/${ID_INEXISTENTE}/recusa`],
  ] as const)('CA-15 · sessão de doador recebe 403 em %s %s', async (metodo, rota) => {
    // Arrange
    const nome = `ca15-doador-${metodo}-${rota.split('/').pop() ?? ''}`
    await criarDoador(nome, { situacao: 'aprovada' })
    const cookieDoDoador = await sessaoDe(nome)

    // Act
    const resposta = await servidor()[metodo](rota).set('Cookie', cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it('CA-15 · sessão de instituição recebe 403', async () => {
    // Arrange
    await prisma.conta.create({
      data: {
        email: `ca15-instituicao${DOMINIO}`,
        senhaHash,
        perfil: 'instituicao',
        situacao: 'aprovada',
        emailConfirmadoEm: new Date(),
        termosAceitosEm: new Date(),
        versaoDosTermos: 'rascunho',
      },
    })
    const cookieDaInstituicao = await sessaoDe('ca15-instituicao')

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDaInstituicao)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it('CA-15 · sem sessão recebe 401', async () => {
    // Act
    const resposta = await servidor().post(`/cadastros/${ID_INEXISTENTE}/aprovacao`)

    // Assert
    expect(resposta.status).toBe(401)
  })
})
