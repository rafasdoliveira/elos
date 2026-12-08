import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias, apagadas antes e depois (SPEC-007)
const DOMINIO = '@ofertas-e2e.elos.test'
const SENHA = 'senha-bem-longa'

// Os testes fazem mais logins que o limite do /auth/entrar, que tem teste próprio na SPEC-002
const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

const UM_DIA = 24 * 60 * 60 * 1000

let app: INestApplication<App>
let prisma: PrismaService
let senhaHash: string
let cookieDoDoador: string

function servidor() {
  return request(app.getHttpServer())
}

// O dia em Fortaleza, deslocado de hoje: a validade é comparada com o dia de lá
function dia(deslocamento: number): string {
  return hojeEmFortaleza(new Date(Date.now() + deslocamento * UM_DIA))
}

function item(dados: Record<string, unknown> = {}) {
  return {
    quantidade: 10,
    pesoDaUnidade: 0.5,
    comprimento: 30,
    largura: 20,
    altura: 10,
    fragil: false,
    refrigerado: false,
    ...dados,
  }
}

function oferta(dados: Record<string, unknown> = {}) {
  return {
    produto: 'Pão francês',
    categoria: 'alimentos',
    validade: dia(1),
    itens: [item()],
    ...dados,
  }
}

async function criarConta(nome: string, perfil: 'empresa' | 'instituicao' | 'admin') {
  await prisma.conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil,
      situacao: 'aprovada',
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
      ...(perfil === 'empresa' && {
        doador: {
          create: {
            // Fictício e fora da faixa dos outros e2e, para o índice único
            cnpj: '80000001000180',
            razaoSocial: 'PADARIA EXEMPLO LTDA',
            responsavel: 'Maria Exemplo',
            endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
            consulta: 'feita',
          },
        },
      }),
    },
  })
}

// O cookie acesso tem Path=/api, que o supertest não manda para /ofertas: vai no cabeçalho
async function sessaoDe(nome: string): Promise<string> {
  const resposta = await servidor()
    .post('/auth/entrar')
    .send({ email: `${nome}${DOMINIO}`, senha: SENHA })
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  const acesso = linhas.find((linha) => linha.startsWith('acesso=')) ?? ''
  return acesso.split(';')[0] ?? ''
}

function publicar(corpo: unknown, cookie = cookieDoDoador) {
  return servidor()
    .post('/ofertas')
    .set('Cookie', cookie)
    .send(corpo as object)
}

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ThrottlerStorage)
    .useValue(limiteDesligado)
    .compile()
  app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  prisma = app.get(PrismaService)
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await criarConta('doador', 'empresa')
  await criarConta('instituicao', 'instituicao')
  await criarConta('admin', 'admin')
  cookieDoDoador = await sessaoDe('doador')
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Publicar oferta (e2e)', () => {
  it('CA-1 · publica a oferta disponível, com o modo moto e os itens', async () => {
    // Act
    const resposta = await publicar(oferta())

    // Assert
    const id = (resposta.body as { id: string }).id
    const gravada = await prisma.oferta.findUnique({ where: { id }, include: { itens: true } })
    expect(resposta.status).toBe(201)
    expect(gravada).toMatchObject({ situacao: 'disponivel', modo: 'moto', produto: 'Pão francês' })
    expect(gravada?.itens).toHaveLength(1)
  })

  it('CA-3 · recusa a oferta sem itens com 400', async () => {
    // Act
    const resposta = await publicar(oferta({ itens: [] }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-3 · recusa a oferta com mais de 20 itens com 400', async () => {
    // Act
    const resposta = await publicar(oferta({ itens: Array.from({ length: 21 }, () => item()) }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-6 · grava o modo retirada acima de 150 kg', async () => {
    // Act
    const resposta = await publicar(oferta({ itens: [item({ quantidade: 400 })] }))

    // Assert
    expect(resposta.body).toMatchObject({ modo: 'retirada' })
  })

  it('CA-7 · grava o modo retirada com um item refrigerado', async () => {
    // Act
    const resposta = await publicar(oferta({ itens: [item({ refrigerado: true })] }))

    // Assert
    expect(resposta.body).toMatchObject({ modo: 'retirada' })
  })

  it('CA-8 · ignora o modo enviado e grava o calculado', async () => {
    // Act
    const resposta = await publicar(oferta({ modo: 'moto', itens: [item({ refrigerado: true })] }))

    // Assert
    const gravada = await prisma.oferta.findUnique({
      where: { id: (resposta.body as { id: string }).id },
    })
    expect(gravada?.modo).toBe('retirada')
  })

  it('CA-10 · recusa a validade de ontem com 400 e a mensagem', async () => {
    // Act
    const resposta = await publicar(oferta({ validade: dia(-1) }))

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({
      mensagem: 'A validade já passou. Ofertas vencidas não podem ser publicadas.',
    })
  })

  it('CA-11 · aceita a validade de hoje', async () => {
    // Act
    const resposta = await publicar(oferta({ validade: dia(0) }))

    // Assert
    expect(resposta.status).toBe(201)
  })

  it('CA-13 · recusa medicamentos com 422 e a mensagem', async () => {
    // Act
    const resposta = await publicar(oferta({ categoria: 'medicamentos' }))

    // Assert
    expect(resposta.status).toBe(422)
    expect(resposta.body).toMatchObject({ mensagem: 'Esta categoria ainda não está aberta.' })
  })

  it('CA-15 · recusa a oferta sem produto com 400', async () => {
    // Act
    const resposta = await publicar(oferta({ produto: '' }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-16 · recusa a quantidade zero com 400', async () => {
    // Act
    const resposta = await publicar(oferta({ itens: [item({ quantidade: 0 })] }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-17 · recusa a sessão de instituição com 403', async () => {
    // Arrange
    const cookie = await sessaoDe('instituicao')

    // Act
    const resposta = await publicar(oferta(), cookie)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it('CA-17 · recusa a sessão de admin com 403', async () => {
    // Arrange
    const cookie = await sessaoDe('admin')

    // Act
    const resposta = await publicar(oferta(), cookie)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it('CA-17 · recusa sem sessão com 401', async () => {
    // Act
    const resposta = await servidor().post('/ofertas').send(oferta())

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-19 · responde só com o id opaco e o modo', async () => {
    // Act
    const resposta = await publicar(oferta())

    // Assert
    expect(Object.keys(resposta.body as object).sort()).toEqual(['id', 'modo'])
    expect((resposta.body as { id: string }).id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )
  })
})
