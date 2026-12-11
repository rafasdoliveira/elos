import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { OfertasService } from '../src/modulos/ofertas/ofertas.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias, apagadas antes e depois (SPEC-007)
const DOMINIO = '@ofertas-e2e.elos.test'
const SENHA = 'senha-bem-longa'

// Os testes fazem mais logins que o limite do /auth/entrar, que tem teste próprio na SPEC-002
const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

const UM_DIA = 24 * 60 * 60 * 1000
const MENSAGEM_DA_VALIDADE =
  'A validade precisa ser a partir de amanhã. Produtos que vencem hoje não podem ser doados pelo Elos.'

let app: INestApplication<App>
let prisma: PrismaService
let senhaHash: string
let cookieDoDoador: string
let cookieDeOutroDoador: string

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
    // Vai de moto: o telefone para a coleta é obrigatório (SPEC-019, CA-12)
    telefoneParaColeta: '(85) 90000-0001',
    ...dados,
  }
}

async function criarConta(
  nome: string,
  perfil: 'empresa' | 'instituicao' | 'admin',
  cnpj = '80000001000180',
) {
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
            cnpj,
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
  await criarConta('outro-doador', 'empresa', '80000002000160')
  cookieDoDoador = await sessaoDe('doador')
  cookieDeOutroDoador = await sessaoDe('outro-doador')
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
      mensagem: MENSAGEM_DA_VALIDADE,
    })
  })

  it('CA-10 · recusa a validade de hoje com 400 e a mesma mensagem', async () => {
    // Act
    const resposta = await publicar(oferta({ validade: dia(0) }))

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: MENSAGEM_DA_VALIDADE })
  })

  it('CA-11 · aceita a validade de amanhã', async () => {
    // Act
    const resposta = await publicar(oferta({ validade: dia(1) }))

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

type OfertaListada = { id: string; situacao: string; itens: number; validade: string }

async function publicada(dados: Record<string, unknown> = {}, cookie = cookieDoDoador) {
  const resposta = await publicar(oferta(dados), cookie)
  return (resposta.body as { id: string }).id
}

function listar(cookie = cookieDoDoador) {
  return servidor().get('/ofertas').set('Cookie', cookie)
}

function cancelar(id: string, cookie = cookieDoDoador) {
  return servidor().post(`/ofertas/${id}/cancelamento`).set('Cookie', cookie)
}

describe('Minhas ofertas (e2e)', () => {
  it('CA-1 · lista as ofertas do doador, a mais nova primeiro', async () => {
    // Arrange
    const antiga = await publicada({ produto: 'Bolo' })
    const nova = await publicada({ produto: 'Pão de forma', itens: [item(), item(), item()] })

    // Act
    const resposta = await listar()

    // Assert
    const ofertas = resposta.body as OfertaListada[]
    const ids = ofertas.map(({ id }) => id)
    expect(resposta.status).toBe(200)
    expect(ids.indexOf(nova)).toBeLessThan(ids.indexOf(antiga))
    expect(ofertas.find(({ id }) => id === nova)).toMatchObject({ itens: 3, validade: dia(1) })
  })

  it('CA-4 · não traz as ofertas de outro doador', async () => {
    // Arrange
    const deOutro = await publicada({}, cookieDeOutroDoador)

    // Act
    const resposta = await listar()

    // Assert
    expect((resposta.body as OfertaListada[]).map(({ id }) => id)).not.toContain(deOutro)
  })

  it('CA-5 · traz só id, produto, categoria, validade, itens, modo e situação', async () => {
    // Arrange
    await publicada({ condicoes: 'Retirar até as 18h' })

    // Act
    const resposta = await listar()

    // Assert
    const [primeira] = resposta.body as object[]
    expect(Object.keys(primeira ?? {}).sort()).toEqual(
      ['categoria', 'id', 'itens', 'modo', 'produto', 'situacao', 'validade'].sort(),
    )
  })

  it('CA-6 · cancela a oferta aguardando conexão, com a data do cancelamento', async () => {
    // Arrange
    const id = await publicada()

    // Act
    const resposta = await cancelar(id)

    // Assert
    const gravada = await prisma.oferta.findUnique({ where: { id } })
    expect(resposta.status).toBe(204)
    expect(gravada?.situacao).toBe('cancelada')
    expect(gravada?.canceladaEm).toBeInstanceOf(Date)
  })

  it('CA-8 · recusa cancelar de novo com 409 e a mensagem', async () => {
    // Arrange
    const id = await publicada()
    await cancelar(id)

    // Act
    const resposta = await cancelar(id)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Só ofertas aguardando conexão podem ser canceladas.',
    })
  })

  it('CA-9 · responde 404 para a oferta de outro doador, sem cancelá-la', async () => {
    // Arrange
    const deOutro = await publicada({}, cookieDeOutroDoador)

    // Act
    const resposta = await cancelar(deOutro)

    // Assert
    const gravada = await prisma.oferta.findUnique({ where: { id: deOutro } })
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Oferta não encontrada.' })
    expect(gravada?.situacao).toBe('disponivel')
  })

  it('CA-9 · responde 404 para um id que não existe', async () => {
    // Act
    const resposta = await cancelar('7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f')

    // Assert
    expect(resposta.status).toBe(404)
  })

  it('CA-11 · expira a oferta disponível com a validade vencida', async () => {
    // Arrange
    const id = await publicada()
    await prisma.oferta.update({
      where: { id },
      data: { validade: new Date(`${dia(-1)}T00:00:00Z`) },
    })

    // Act
    await app.get(OfertasService).expirarVencidas(new Date())

    // Assert
    const gravada = await prisma.oferta.findUnique({ where: { id } })
    expect(gravada?.situacao).toBe('expirada')
    expect(gravada?.expiradaEm).toBeInstanceOf(Date)
  })

  it('CA-11 · não expira a oferta com a validade de hoje', async () => {
    // Arrange
    const id = await publicada()
    await prisma.oferta.update({
      where: { id },
      data: { validade: new Date(`${dia(0)}T00:00:00Z`) },
    })

    // Act
    await app.get(OfertasService).expirarVencidas(new Date())

    // Assert
    const gravada = await prisma.oferta.findUnique({ where: { id } })
    expect(gravada?.situacao).toBe('disponivel')
  })

  it('CA-13 · a oferta cancelada continua cancelada depois da validade', async () => {
    // Arrange
    const id = await publicada()
    await cancelar(id)
    await prisma.oferta.update({
      where: { id },
      data: { validade: new Date(`${dia(-1)}T00:00:00Z`) },
    })

    // Act
    await app.get(OfertasService).expirarVencidas(new Date())

    // Assert
    const gravada = await prisma.oferta.findUnique({ where: { id } })
    expect(gravada?.situacao).toBe('cancelada')
  })

  it('CA-14 · recusa a lista e o cancelamento para instituição e admin com 403', async () => {
    // Arrange
    const id = await publicada()
    const instituicao = await sessaoDe('instituicao')
    const admin = await sessaoDe('admin')

    // Act
    const respostas = await Promise.all([
      listar(instituicao),
      cancelar(id, instituicao),
      listar(admin),
      cancelar(id, admin),
    ])

    // Assert
    expect(respostas.map(({ status }) => status)).toEqual([403, 403, 403, 403])
  })

  it('CA-14 · recusa a lista e o cancelamento sem sessão com 401', async () => {
    // Act
    const respostas = await Promise.all([
      servidor().get('/ofertas'),
      servidor().post('/ofertas/7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f/cancelamento'),
    ])

    // Assert
    expect(respostas.map(({ status }) => status)).toEqual([401, 401])
  })
})
