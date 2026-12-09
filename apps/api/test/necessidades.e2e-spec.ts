import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { NecessidadesService } from '../src/modulos/necessidades/necessidades.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias, apagadas antes e depois (SPEC-006)
const DOMINIO = '@necessidades-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const UM_DIA = 24 * 60 * 60 * 1000

// Os testes fazem mais logins que o limite do /auth/entrar, que tem teste próprio na SPEC-002
const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

type Perfil = 'empresa' | 'instituicao' | 'admin'
type Frente = 'alimentacao' | 'saude' | 'assistencia_social'

let app: INestApplication<App>
let prisma: PrismaService
let senhaHash: string
let cookieDaInstituicao: string
let cookieDeOutraInstituicao: string

function servidor() {
  return request(app.getHttpServer())
}

// O dia em Fortaleza, deslocado de hoje: a data-limite é comparada com o dia de lá
function dia(deslocamento: number): string {
  return hojeEmFortaleza(new Date(Date.now() + deslocamento * UM_DIA))
}

function necessidade(dados: Record<string, unknown> = {}) {
  return {
    descricao: 'Arroz',
    categoria: 'alimentos',
    quantidade: 60,
    unidade: 'pacotes',
    prioridade: 'alta',
    ...dados,
  }
}

async function criarConta(
  nome: string,
  perfil: Perfil,
  cnpj: string,
  frente: Frente = 'alimentacao',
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
      ...(perfil === 'instituicao' && {
        instituicao: {
          create: {
            // Fictício e fora da faixa dos outros e2e, para o índice único
            cnpj,
            razaoSocial: 'ASSOCIACAO EXEMPLO',
            responsavel: 'Maria Exemplo',
            endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
            frente,
            consulta: 'feita',
          },
        },
      }),
      ...(perfil === 'empresa' && {
        doador: {
          create: {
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

// O cookie acesso tem Path=/api, que o supertest não manda para /necessidades: vai no cabeçalho
async function sessaoDe(nome: string): Promise<string> {
  const resposta = await servidor()
    .post('/auth/entrar')
    .send({ email: `${nome}${DOMINIO}`, senha: SENHA })
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  const acesso = linhas.find((linha) => linha.startsWith('acesso=')) ?? ''
  return acesso.split(';')[0] ?? ''
}

function registrar(corpo: unknown, cookie = cookieDaInstituicao) {
  return servidor()
    .post('/necessidades')
    .set('Cookie', cookie)
    .send(corpo as object)
}

async function registrada(dados: Record<string, unknown> = {}): Promise<string> {
  const resposta = await registrar(necessidade(dados))
  return (resposta.body as { id: string }).id
}

function listar(situacao: string, cookie = cookieDaInstituicao) {
  return servidor().get(`/necessidades?situacao=${situacao}`).set('Cookie', cookie)
}

function ids(resposta: { body: unknown }): string[] {
  return (resposta.body as { id: string }[]).map(({ id }) => id)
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
  await criarConta('instituicao', 'instituicao', '81000001000100')
  await criarConta('outra', 'instituicao', '81000002000165')
  await criarConta('saude', 'instituicao', '81000003000101', 'saude')
  await criarConta('doador', 'empresa', '81000004000146')
  await criarConta('admin', 'admin', '')
  cookieDaInstituicao = await sessaoDe('instituicao')
  cookieDeOutraInstituicao = await sessaoDe('outra')
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Registrar necessidade (e2e)', () => {
  it('CA-1 · responde 201 com a necessidade aberta e 0 atendido', async () => {
    // Act
    const resposta = await registrar(necessidade())

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toMatchObject({
      descricao: 'Arroz',
      quantidade: 60,
      atendido: 0,
      unidade: 'pacotes',
      prioridade: 'alta',
      situacao: 'aberta',
      dataLimite: null,
    })
  })

  it('CA-3 · a categoria fora da frente responde 422 e nada é gravado', async () => {
    // Act
    const resposta = await registrar(necessidade({ categoria: 'higiene', descricao: 'ca3' }))

    // Assert
    expect(resposta.status).toBe(422)
    expect(resposta.body).toMatchObject({
      mensagem: 'Esta categoria não é aceita pela frente da instituição.',
    })
    expect(await prisma.necessidade.count({ where: { descricao: 'ca3' } })).toBe(0)
  })

  it('CA-4 · medicamentos responde 422, mesmo na frente de saúde', async () => {
    // Arrange
    const cookie = await sessaoDe('saude')

    // Act
    const resposta = await registrar(
      necessidade({ categoria: 'medicamentos', descricao: 'ca4' }),
      cookie,
    )

    // Assert
    expect(resposta.status).toBe(422)
    expect(resposta.body).toMatchObject({ mensagem: 'Esta categoria ainda não está aberta.' })
    expect(await prisma.necessidade.count({ where: { descricao: 'ca4' } })).toBe(0)
  })

  it('CA-5 · a quantidade zero responde 400', async () => {
    // Act
    const resposta = await registrar(necessidade({ quantidade: 0 }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-6 · "O que precisamos" acima de 120 caracteres responde 400', async () => {
    // Act
    const resposta = await registrar(necessidade({ descricao: 'a'.repeat(121) }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-7 · aceita a data-limite de hoje', async () => {
    // Act
    const resposta = await registrar(necessidade({ dataLimite: dia(0) }))

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toMatchObject({ dataLimite: dia(0) })
  })

  it('CA-8 · a data-limite de ontem responde 400 com a mensagem', async () => {
    // Act
    const resposta = await registrar(necessidade({ dataLimite: dia(-1) }))

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: 'Escolha hoje ou uma data futura.' })
  })
})

describe('Data-limite (e2e)', () => {
  it('CA-9 · a aberta com a data-limite vencida fica encerrada pela data-limite', async () => {
    // Arrange
    const id = await registrada({ dataLimite: dia(0) })

    // Act
    await app.get(NecessidadesService).encerrarVencidas(new Date(Date.now() + 2 * UM_DIA))

    // Assert
    const gravada = await prisma.necessidade.findUniqueOrThrow({ where: { id } })
    expect(gravada).toMatchObject({ situacao: 'encerrada', motivoDoEncerramento: 'data_limite' })
    expect(gravada.encerradaEm).toBeInstanceOf(Date)
  })

  it('CA-10 · a em andamento com a data-limite vencida continua em andamento', async () => {
    // Arrange
    const id = await registrada({ dataLimite: dia(0) })
    await prisma.necessidade.update({ where: { id }, data: { situacao: 'em_andamento' } })

    // Act
    await app.get(NecessidadesService).encerrarVencidas(new Date(Date.now() + 2 * UM_DIA))

    // Assert
    const gravada = await prisma.necessidade.findUniqueOrThrow({ where: { id } })
    expect(gravada.situacao).toBe('em_andamento')
  })
})

describe('Frente (e2e)', () => {
  it('CA-2 · GET /necessidades/frente devolve a frente da instituição', async () => {
    // Arrange
    const cookie = await sessaoDe('saude')

    // Act
    const resposta = await servidor().get('/necessidades/frente').set('Cookie', cookie)

    // Assert
    expect(resposta.body).toEqual({ frente: 'saude' })
  })
})

describe('Acompanhar (e2e)', () => {
  it('CA-11 · cada situação lista só as dela, as mais novas primeiro', async () => {
    // Arrange
    const antiga = await registrada()
    const nova = await registrada()
    const encerrada = await registrada()
    await servidor()
      .post(`/necessidades/${encerrada}/encerramento`)
      .set('Cookie', cookieDaInstituicao)

    // Act
    const resposta = await listar('aberta')

    // Assert
    const lista = ids(resposta)
    expect(lista.indexOf(nova)).toBeLessThan(lista.indexOf(antiga))
    expect(lista.indexOf(antiga)).toBeGreaterThanOrEqual(0)
    expect(lista).not.toContain(encerrada)
  })

  it('CA-11 · a situação fora das quatro abas responde 400', async () => {
    // Act
    const resposta = await listar('cancelada')

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-19 · a lista não traz as necessidades de outra instituição', async () => {
    // Arrange
    const id = await registrada()

    // Act
    const resposta = await listar('aberta', cookieDeOutraInstituicao)

    // Assert
    expect(ids(resposta)).not.toContain(id)
  })
})

describe('Editar e encerrar (e2e)', () => {
  it('CA-15 · editar a quantidade responde 200 com a necessidade atualizada', async () => {
    // Arrange
    const id = await registrada()

    // Act
    const resposta = await servidor()
      .put(`/necessidades/${id}`)
      .set('Cookie', cookieDaInstituicao)
      .send(necessidade({ quantidade: 80 }))

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toMatchObject({ id, quantidade: 80, atendido: 0 })
  })

  it('CA-16 · a quantidade menor que o já atendido responde 400 com a mensagem', async () => {
    // Arrange
    const id = await registrada()
    await prisma.necessidade.update({ where: { id }, data: { atendido: 40 } })

    // Act
    const resposta = await servidor()
      .put(`/necessidades/${id}`)
      .set('Cookie', cookieDaInstituicao)
      .send(necessidade({ quantidade: 30 }))

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({
      mensagem: 'A quantidade não pode ser menor que o já atendido (40 pacotes).',
    })
  })

  it('CA-17 · encerrar responde 204 e a necessidade vai para as encerradas pela instituição', async () => {
    // Arrange
    const id = await registrada()

    // Act
    const resposta = await servidor()
      .post(`/necessidades/${id}/encerramento`)
      .set('Cookie', cookieDaInstituicao)

    // Assert
    const gravada = await prisma.necessidade.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(204)
    expect(gravada).toMatchObject({ situacao: 'encerrada', motivoDoEncerramento: 'instituicao' })
    expect(gravada.encerradaEm).toBeInstanceOf(Date)
  })

  it.each([
    ['PUT', ''],
    ['POST', '/encerramento'],
  ])('CA-18 · %s%s da necessidade em andamento responde 409', async (metodo, sufixo) => {
    // Arrange
    const id = await registrada()
    await prisma.necessidade.update({ where: { id }, data: { situacao: 'em_andamento' } })
    const caminho = `/necessidades/${id}${sufixo}`

    // Act
    const resposta = await (metodo === 'PUT' ? servidor().put(caminho) : servidor().post(caminho))
      .set('Cookie', cookieDaInstituicao)
      .send(necessidade())

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Só necessidades abertas podem ser alteradas.',
    })
  })

  it.each([
    ['GET', ''],
    ['PUT', ''],
    ['POST', '/encerramento'],
  ])('CA-19 · %s%s da necessidade de outra instituição responde 404', async (metodo, sufixo) => {
    // Arrange
    const id = await registrada()
    const caminho = `/necessidades/${id}${sufixo}`
    const pedido =
      metodo === 'GET'
        ? servidor().get(caminho)
        : metodo === 'PUT'
          ? servidor().put(caminho).send(necessidade())
          : servidor().post(caminho)

    // Act
    const resposta = await pedido.set('Cookie', cookieDeOutraInstituicao)

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Necessidade não encontrada.' })
  })
})

describe('Permissões (e2e)', () => {
  it.each([
    ['doador', 'GET', '/necessidades?situacao=aberta'],
    ['doador', 'GET', '/necessidades/frente'],
    ['doador', 'POST', '/necessidades'],
    ['admin', 'POST', '/necessidades/7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f/encerramento'],
    ['admin', 'PUT', '/necessidades/7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'],
  ])('CA-20 · sessão de %s em %s %s recebe 403', async (nome, metodo, caminho) => {
    // Arrange
    const cookie = await sessaoDe(nome)
    const pedido =
      metodo === 'GET'
        ? servidor().get(caminho)
        : metodo === 'PUT'
          ? servidor().put(caminho).send(necessidade())
          : servidor().post(caminho).send(necessidade())

    // Act
    const resposta = await pedido.set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it('CA-20 · sem sessão recebe 401', async () => {
    // Act
    const resposta = await servidor().get('/necessidades?situacao=aberta')

    // Assert
    expect(resposta.status).toBe(401)
  })
})
