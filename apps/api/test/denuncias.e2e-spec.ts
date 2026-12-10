import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { ConexoesService } from '../src/modulos/conexoes/conexoes.service.js'
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias, apagadas antes de cada teste e no fim
// (SPEC-022). A rodada olha o banco inteiro: os arquivos e2e rodam um de cada vez
const DOMINIO = '@denuncias-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const UMA_HORA = 60 * 60 * 1000
const UM_DIA = 24 * UMA_HORA

const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

let app: INestApplication<App>
let prisma: PrismaService
let conexoes: ConexoesService
let senhaHash: string
let numero = 0

function servidor() {
  return request(app.getHttpServer())
}

function dia(deslocamento: number): string {
  return hojeEmFortaleza(new Date(Date.now() + deslocamento * UM_DIA))
}

// Fictício e fora da faixa dos outros e2e, para o índice único
function cnpj(): string {
  numero += 1
  return `85${String(numero).padStart(6, '0')}000100`
}

function conta(perfil: 'empresa' | 'instituicao' | 'admin') {
  numero += 1
  return {
    email: `${perfil}${numero}${DOMINIO}`,
    senhaHash,
    perfil,
    situacao: 'aprovada' as const,
    emailConfirmadoEm: new Date(),
    termosAceitosEm: new Date(),
    versaoDosTermos: 'rascunho',
  }
}

async function doador(): Promise<{ id: string; email: string }> {
  const dados = conta('empresa')
  const criada = await prisma.conta.create({
    data: {
      ...dados,
      doador: {
        create: {
          cnpj: cnpj(),
          razaoSocial: 'PADARIA EXEMPLO LTDA',
          responsavel: 'Maria Exemplo',
          endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
          cep: '60110-200',
          consulta: 'feita',
        },
      },
    },
    select: { doador: { select: { id: true } } },
  })
  return { id: criada.doador?.id ?? '', email: dados.email }
}

async function instituicao(): Promise<{ id: string; email: string }> {
  const dados = conta('instituicao')
  const criada = await prisma.conta.create({
    data: {
      ...dados,
      instituicao: {
        create: {
          cnpj: cnpj(),
          razaoSocial: 'ASSOCIACAO EXEMPLO',
          responsavel: 'Joana Exemplo',
          endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
          cep: '60110-100',
          frente: 'alimentacao',
          consulta: 'feita',
        },
      },
    },
    select: { instituicao: { select: { id: true } } },
  })
  return { id: criada.instituicao?.id ?? '', email: dados.email }
}

async function admin(): Promise<string> {
  const dados = conta('admin')
  await prisma.conta.create({ data: dados })
  return dados.email
}

// O cookie acesso tem Path=/api, que o supertest não manda para /propostas: vai no cabeçalho
async function sessaoDe(email: string): Promise<string> {
  const resposta = await servidor().post('/auth/entrar').send({ email, senha: SENHA })
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  return (linhas.find((linha) => linha.startsWith('acesso=')) ?? '').split(';')[0] ?? ''
}

interface Cenario {
  propostaId: string
  ofertaId: string
  necessidadeId: string
  cookie: string
}

// Uma oferta e uma necessidade de 60 pacotes; a rodada da SPEC-010 cria a proposta pendente
async function proposta(): Promise<Cenario> {
  const { id: doadorId } = await doador()
  const inst = await instituicao()
  const { id: ofertaId } = await prisma.oferta.create({
    data: {
      doadorId,
      produto: 'Arroz',
      categoria: 'alimentos',
      validade: new Date(`${dia(1)}T00:00:00Z`),
      condicoes: 'Retirar até as 18h',
      modo: 'moto',
      itens: {
        create: {
          quantidade: 10,
          pesoDaUnidade: 1,
          comprimento: 10,
          largura: 10,
          altura: 10,
          fragil: false,
          refrigerado: false,
        },
      },
    },
    select: { id: true },
  })
  const { id: necessidadeId } = await prisma.necessidade.create({
    data: {
      instituicaoId: inst.id,
      descricao: 'Arroz',
      categoria: 'alimentos',
      quantidade: 60,
      unidade: 'pacotes',
      prioridade: 'alta',
    },
    select: { id: true },
  })
  const propostaId = await conexoes.propor(ofertaId, new Date())
  return {
    propostaId: propostaId ?? '',
    ofertaId,
    necessidadeId,
    cookie: await sessaoDe(inst.email),
  }
}

interface Conversa extends Cenario {
  cookieDoDoador: string
  doDoador: string
  daInstituicao: string
}

// Proposta aceita, com uma mensagem de cada lado (SPEC-013)
async function conversa(): Promise<Conversa> {
  const c = await proposta()
  await servidor()
    .post(`/propostas/${c.propostaId}/aceite`)
    .set('Cookie', c.cookie)
    .send({ atendido: 60 })
  const oferta = await prisma.oferta.findUniqueOrThrow({
    where: { id: c.ofertaId },
    select: { doador: { select: { conta: { select: { email: true } } } } },
  })
  const doDoador = await prisma.mensagem.create({
    data: { propostaId: c.propostaId, autor: 'doador', texto: 'Sou da Padaria Exemplo, do centro' },
  })
  const daInstituicao = await prisma.mensagem.create({
    data: { propostaId: c.propostaId, autor: 'instituicao', texto: 'Pode ser amanhã às 15h?' },
  })
  return {
    ...c,
    cookieDoDoador: await sessaoDe(oferta.doador.conta.email),
    doDoador: doDoador.id,
    daInstituicao: daInstituicao.id,
  }
}

function denunciarPelaInstituicao(c: Conversa, mensagemId: string, corpo: object) {
  return servidor()
    .post(`/propostas/${c.propostaId}/mensagens/${mensagemId}/denuncia`)
    .set('Cookie', c.cookie)
    .send(corpo)
}

function denunciarPeloDoador(c: Conversa, mensagemId: string, corpo: object) {
  return servidor()
    .post(`/ofertas/${c.ofertaId}/mensagens/${mensagemId}/denuncia`)
    .set('Cookie', c.cookieDoDoador)
    .send(corpo)
}

async function denunciada(): Promise<Conversa & { denunciaId: string; cookieDoAdmin: string }> {
  const c = await conversa()
  await denunciarPelaInstituicao(c, c.doDoador, {
    motivo: 'identificacao',
    comentario: 'Disse o nome.',
  })
  const { id } = await prisma.denuncia.findUniqueOrThrow({ where: { mensagemId: c.doDoador } })
  return { ...c, denunciaId: id, cookieDoAdmin: await sessaoDe(await admin()) }
}

function encerrar(cookie: string, id: string, corpo: object) {
  return servidor().post(`/denuncias/${id}/encerramento`).set('Cookie', cookie).send(corpo)
}

// O admin que encerrou não pode ser apagado antes da denúncia (onDelete: Restrict)
async function limpar() {
  await prisma.denuncia.deleteMany({
    where: {
      mensagem: {
        proposta: { necessidade: { instituicao: { conta: { email: { endsWith: DOMINIO } } } } },
      },
    },
  })
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
}

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ThrottlerStorage)
    .useValue(limiteDesligado)
    .overrideProvider(EnvioDeEmail)
    .useValue(new EmailFalso())
    // Sem o agendador: a rodada de verdade, no meio de um teste, mudaria o que ele confere
    .overrideProvider(RodadaDaConexao)
    .useValue({})
    .compile()
  app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  prisma = app.get(PrismaService)
  conexoes = app.get(ConexoesService)
})

beforeEach(limpar)

afterAll(async () => {
  await limpar()
  await app.close()
})

describe('Denunciar (e2e)', () => {
  it('CA-1 · a instituição denuncia a mensagem do doador e ela passa a vir marcada', async () => {
    // Arrange
    const c = await conversa()

    // Act
    const resposta = await denunciarPelaInstituicao(c, c.doDoador, {
      motivo: 'identificacao',
      comentario: 'Disse o nome.',
    })

    // Assert
    expect(resposta.status).toBe(201)
    const gravada = await prisma.denuncia.findUniqueOrThrow({ where: { mensagemId: c.doDoador } })
    expect(gravada).toMatchObject({
      motivo: 'identificacao',
      comentario: 'Disse o nome.',
      resultado: null,
    })
    const lista = await servidor()
      .get(`/propostas/${c.propostaId}/mensagens`)
      .set('Cookie', c.cookie)
    expect(lista.body).toContainEqual(expect.objectContaining({ id: c.doDoador, denunciada: true }))
  })

  it('CA-1 · o doador denuncia a mensagem da instituição', async () => {
    // Arrange
    const c = await conversa()

    // Act
    const resposta = await denunciarPeloDoador(c, c.daInstituicao, { motivo: 'desrespeito' })

    // Assert
    expect(resposta.status).toBe(201)
    expect(await prisma.denuncia.count({ where: { mensagemId: c.daInstituicao } })).toBe(1)
  })

  it.each([
    ['a própria mensagem', (c: Conversa) => c.daInstituicao],
    ['um id fora do formato', () => 'nao-e-uuid'],
  ])('CA-2 · denunciar %s responde 404 e não grava', async (_caso, mensagemDe) => {
    // Arrange
    const c = await conversa()

    // Act
    const resposta = await denunciarPelaInstituicao(c, mensagemDe(c), { motivo: 'outro' })

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Mensagem não encontrada.' })
    expect(await prisma.denuncia.count({ where: { mensagem: { propostaId: c.propostaId } } })).toBe(
      0,
    )
  })

  it('CA-2 · denunciar a mensagem de outra conversa responde 404 e não grava', async () => {
    // Arrange
    const c = await conversa()
    const outra = await conversa()

    // Act
    const resposta = await denunciarPelaInstituicao(c, outra.doDoador, { motivo: 'outro' })

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Mensagem não encontrada.' })
    expect(await prisma.denuncia.count({ where: { mensagemId: outra.doDoador } })).toBe(0)
  })

  it.each([
    ['sem motivo', {}],
    ['com o comentário de 501 caracteres', { motivo: 'outro', comentario: 'a'.repeat(501) }],
  ])('CA-3 · a denúncia %s responde 400', async (_caso, corpo) => {
    // Arrange
    const c = await conversa()

    // Act
    const resposta = await denunciarPelaInstituicao(c, c.doDoador, corpo)

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-4 · denunciar de novo responde 409 e não grava outra', async () => {
    // Arrange
    const c = await conversa()
    await denunciarPelaInstituicao(c, c.doDoador, { motivo: 'outro' })

    // Act
    const resposta = await denunciarPelaInstituicao(c, c.doDoador, { motivo: 'desrespeito' })

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Você já denunciou esta mensagem.' })
    expect(await prisma.denuncia.count({ where: { mensagemId: c.doDoador } })).toBe(1)
  })

  it('CA-5 · para o autor, a mensagem denunciada vem sem a marca', async () => {
    // Arrange
    const c = await conversa()
    await denunciarPelaInstituicao(c, c.doDoador, { motivo: 'identificacao' })

    // Act
    const resposta = await servidor()
      .get(`/ofertas/${c.ofertaId}/mensagens`)
      .set('Cookie', c.cookieDoDoador)

    // Assert
    expect(resposta.body).toContainEqual(
      expect.objectContaining({ id: c.doDoador, denunciada: false, removida: false }),
    )
  })
})

describe('Analisar (e2e)', () => {
  it('CA-6 · as abertas vêm da mais antiga à mais recente', async () => {
    // Arrange
    const primeira = await denunciada()
    const segunda = await denunciada()

    // Act
    const resposta = await servidor()
      .get('/denuncias?situacao=aberta')
      .set('Cookie', primeira.cookieDoAdmin)

    // Assert
    const ids = (resposta.body as { id: string }[]).map((d) => d.id)
    expect(ids.indexOf(primeira.denunciaId)).toBeLessThan(ids.indexOf(segunda.denunciaId))
  })

  it('CA-6 · a lista das abertas traz o motivo, quem denunciou, o trecho e o código da conexão', async () => {
    // Arrange
    const c = await denunciada()

    // Act
    const resposta = await servidor()
      .get('/denuncias?situacao=aberta')
      .set('Cookie', c.cookieDoAdmin)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toContainEqual({
      id: c.denunciaId,
      criadaEm: expect.any(String) as string,
      motivo: 'identificacao',
      denunciante: 'instituicao',
      trecho: 'Sou da Padaria Exemplo, do centro',
      conexao: c.propostaId.slice(0, 8).toUpperCase(),
      encerramento: null,
    })
  })

  it('CA-8 · o detalhe traz a conversa só com os lados, sem dado das contas', async () => {
    // Arrange
    const c = await denunciada()

    // Act
    const resposta = await servidor()
      .get(`/denuncias/${c.denunciaId}`)
      .set('Cookie', c.cookieDoAdmin)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toMatchObject({ comentario: 'Disse o nome.', mensagemId: c.doDoador })
    expect(
      (resposta.body as { conversa: { autor: string }[] }).conversa.map((m) => m.autor),
    ).toEqual(['doador', 'instituicao'])
    expect(JSON.stringify(resposta.body)).not.toMatch(
      /@|EXEMPLO LTDA|ASSOCIACAO|RUA EXEMPLO|contaId/,
    )
  })

  it('CA-9 · encerrar como procedente grava o resultado, a observação, o admin e o momento', async () => {
    // Arrange
    const c = await denunciada()
    const antes = Date.now()

    // Act
    const resposta = await encerrar(c.cookieDoAdmin, c.denunciaId, {
      resultado: 'procedente',
      observacao: 'Disse o nome da padaria.',
    })

    // Assert
    expect(resposta.status).toBe(200)
    const gravada = await prisma.denuncia.findUniqueOrThrow({
      where: { id: c.denunciaId },
      include: { encerradaPor: { select: { email: true } } },
    })
    expect(gravada).toMatchObject({
      resultado: 'procedente',
      observacao: 'Disse o nome da padaria.',
    })
    expect(gravada.encerradaPor?.email).toMatch(/^admin.*@denuncias-e2e\.elos\.test$/)
    expect(gravada.encerradaEm?.getTime()).toBeGreaterThanOrEqual(antes - 1000)
  })

  it('CA-10 · a procedente chega removida e sem o texto para os dois lados', async () => {
    // Arrange
    const c = await denunciada()
    await encerrar(c.cookieDoAdmin, c.denunciaId, { resultado: 'procedente', observacao: 'Ok.' })

    // Act
    const [daInstituicao, doDoador] = await Promise.all([
      servidor().get(`/propostas/${c.propostaId}/mensagens`).set('Cookie', c.cookie),
      servidor().get(`/ofertas/${c.ofertaId}/mensagens`).set('Cookie', c.cookieDoDoador),
    ])

    // Assert
    for (const resposta of [daInstituicao, doDoador]) {
      expect(resposta.body).toContainEqual(
        expect.objectContaining({ id: c.doDoador, texto: '', removida: true }),
      )
      expect(JSON.stringify(resposta.body)).not.toContain('Padaria Exemplo')
    }
  })

  it('CA-11 · a improcedente deixa a mensagem como estava', async () => {
    // Arrange
    const c = await denunciada()
    await encerrar(c.cookieDoAdmin, c.denunciaId, { resultado: 'improcedente', observacao: 'Ok.' })

    // Act
    const resposta = await servidor()
      .get(`/ofertas/${c.ofertaId}/mensagens`)
      .set('Cookie', c.cookieDoDoador)

    // Assert
    expect(resposta.body).toContainEqual(
      expect.objectContaining({
        id: c.doDoador,
        texto: 'Sou da Padaria Exemplo, do centro',
        removida: false,
      }),
    )
  })

  it.each([
    ['sem resultado', { observacao: 'Ok.' }],
    ['sem observação', { resultado: 'procedente', observacao: '' }],
    [
      'com a observação de 501 caracteres',
      { resultado: 'procedente', observacao: 'a'.repeat(501) },
    ],
  ])('CA-12 · encerrar %s responde 400', async (_caso, corpo) => {
    // Arrange
    const c = await denunciada()

    // Act
    const resposta = await encerrar(c.cookieDoAdmin, c.denunciaId, corpo)

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-13 · o segundo admin a encerrar recebe 409 e o encerramento do primeiro fica', async () => {
    // Arrange
    const c = await denunciada()
    await encerrar(c.cookieDoAdmin, c.denunciaId, {
      resultado: 'procedente',
      observacao: 'Primeiro.',
    })
    const outroAdmin = await sessaoDe(await admin())

    // Act
    const resposta = await encerrar(outroAdmin, c.denunciaId, {
      resultado: 'improcedente',
      observacao: 'Segundo.',
    })

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Esta denúncia já foi encerrada.' })
    const gravada = await prisma.denuncia.findUniqueOrThrow({ where: { id: c.denunciaId } })
    expect(gravada).toMatchObject({ resultado: 'procedente', observacao: 'Primeiro.' })
  })
})

describe('Acesso (e2e)', () => {
  const ROTAS = [
    [
      'GET /denuncias',
      (cookie: string) => servidor().get('/denuncias?situacao=aberta').set('Cookie', cookie),
    ],
    [
      'GET /denuncias/:id',
      (cookie: string) =>
        servidor().get('/denuncias/00000000-0000-4000-8000-000000000000').set('Cookie', cookie),
    ],
    [
      'POST /denuncias/:id/encerramento',
      (cookie: string) =>
        encerrar(cookie, '00000000-0000-4000-8000-000000000000', {
          resultado: 'procedente',
          observacao: 'Ok.',
        }),
    ],
  ] as const

  it.each(ROTAS)(
    'CA-15 · as sessões de doador e de instituição recebem 403 em %s',
    async (_rota, chamar) => {
      // Arrange
      const c = await conversa()

      // Act
      const respostas = await Promise.all([chamar(c.cookie), chamar(c.cookieDoDoador)])

      // Assert
      expect(respostas.map((r) => r.status)).toEqual([403, 403])
    },
  )

  it.each(ROTAS)('CA-15 · sem sessão, %s recebe 401', async (_rota, chamar) => {
    // Act
    const resposta = await chamar('')

    // Assert
    expect(resposta.status).toBe(401)
  })
})
