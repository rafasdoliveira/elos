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
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias, apagadas antes de cada teste e no fim
// (SPEC-032 e SPEC-033). A rodada olha o banco inteiro: os arquivos e2e rodam um de cada vez
const DOMINIO = '@administracao-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const UM_DIA = 24 * 60 * 60 * 1000

const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

let app: INestApplication<App>
let prisma: PrismaService
let senhaHash: string
let numero = 0
let proposta: string

function servidor() {
  return request(app.getHttpServer())
}

// Fictício e fora da faixa dos outros e2e, para o índice único
function cnpj(): string {
  numero += 1
  return `83${String(numero).padStart(6, '0')}000100`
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

async function criar(perfil: 'empresa' | 'instituicao' | 'admin') {
  const dados = conta(perfil)
  const empresa = {
    razaoSocial: perfil === 'empresa' ? 'PADARIA DA AUDITORIA LTDA' : 'PROJETO DA AUDITORIA',
    responsavel: 'Maria Exemplo',
    consulta: 'feita' as const,
  }
  const endereco = 'RUA EXEMPLO, 100 - CENTRO - FORTALEZA/CE'
  const criada = await prisma.conta.create({
    data: {
      ...dados,
      ...(perfil === 'empresa' && {
        doador: { create: { ...empresa, cnpj: cnpj(), endereco, cep: '60110-200' } },
      }),
      ...(perfil === 'instituicao' && {
        instituicao: {
          create: { ...empresa, cnpj: cnpj(), endereco, cep: '60110-100', frente: 'alimentacao' },
        },
      }),
    },
    select: { id: true, doador: { select: { id: true } }, instituicao: { select: { id: true } } },
  })
  return { ...criada, email: dados.email }
}

async function sessaoDe(email: string): Promise<string> {
  const resposta = await servidor().post('/auth/entrar').send({ email, senha: SENHA })
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  return (linhas.find((linha) => linha.startsWith('acesso=')) ?? '').split(';')[0] ?? ''
}

// Uma oferta, uma necessidade e a proposta aceita por retirada que a auditoria mostra
async function cenario() {
  const doador = await criar('empresa')
  const instituicao = await criar('instituicao')
  const agora = Date.now()
  const { id: ofertaId } = await prisma.oferta.create({
    data: {
      doadorId: doador.doador?.id ?? '',
      produto: 'Pão da auditoria',
      categoria: 'alimentos',
      validade: new Date(agora + 2 * UM_DIA),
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
      instituicaoId: instituicao.instituicao?.id ?? '',
      descricao: 'Pão da auditoria',
      categoria: 'alimentos',
      quantidade: 10,
      unidade: 'pacotes',
      prioridade: 'alta',
    },
    select: { id: true },
  })
  const criada = await prisma.proposta.create({
    data: {
      ofertaId,
      necessidadeId,
      situacao: 'aceita',
      pontuacao: 88,
      prioridade: 100,
      urgencia: 80,
      proximidade: 90,
      equidade: 70,
      pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
      diasSemDoacao: 5,
      aceitasEm30Dias: 1,
      prazo: new Date(agora + UM_DIA),
      respondidaEm: new Date(agora),
      chegada: 'retirada',
      retiradaEm: new Date(agora),
    },
    select: { id: true },
  })
  return { proposta: criada.id }
}

async function limpar() {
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
})

beforeEach(async () => {
  await limpar()
  const criado = await cenario()
  proposta = criado.proposta
})

afterAll(async () => {
  await limpar()
  await app.close()
})

describe('Listas da auditoria (e2e)', () => {
  it('CA-1 · o admin vê as ofertas com a razão social e o CNPJ do doador', async () => {
    // Arrange
    const admin = await criar('admin')
    const cookie = await sessaoDe(admin.email)

    // Act
    const resposta = await servidor().get('/admin/ofertas').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body[0]).toMatchObject({
      doador: { razaoSocial: 'PADARIA DA AUDITORIA LTDA', cnpj: expect.any(String) as string },
      produto: 'Pão da auditoria',
      situacao: 'disponivel',
    })
  })

  it('CA-5 · o admin vê as necessidades com a razão social da instituição', async () => {
    // Arrange
    const admin = await criar('admin')
    const cookie = await sessaoDe(admin.email)

    // Act
    const resposta = await servidor().get('/admin/necessidades').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body[0]).toMatchObject({
      instituicao: { razaoSocial: 'PROJETO DA AUDITORIA' },
      descricao: 'Pão da auditoria',
      prioridade: 'alta',
    })
  })

  it('CA-9 · o admin vê as conexões com as duas partes e a retirada', async () => {
    // Arrange
    const admin = await criar('admin')
    const cookie = await sessaoDe(admin.email)

    // Act
    const resposta = await servidor().get('/admin/conexoes').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body[0]).toMatchObject({
      doador: { razaoSocial: 'PADARIA DA AUDITORIA LTDA', cnpj: expect.any(String) as string },
      instituicao: {
        razaoSocial: 'PROJETO DA AUDITORIA',
        cnpj: expect.any(String) as string,
      },
      situacao: 'aceita',
      chegada: 'retirada',
    })
  })

  it('CA-14 · sem sessão responde 401', async () => {
    // Act
    const resposta = await servidor().get('/admin/ofertas')

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-14 · outro perfil responde 403 sem devolver dado', async () => {
    // Arrange
    const doador = await criar('empresa')
    const cookie = await sessaoDe(doador.email)

    // Act
    const resposta = await servidor().get('/admin/ofertas').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.body).not.toHaveProperty('0')
  })
})

describe('Auditoria da conexão (e2e)', () => {
  it('CA-3 · o admin lê a pontuação, a linha do tempo e a conversa vazia', async () => {
    // Arrange
    const admin = await criar('admin')
    const cookie = await sessaoDe(admin.email)

    // Act
    const resposta = await servidor().get(`/admin/conexoes/${proposta}`).set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body.pontuacao.total).toBe(88)
    expect(resposta.body.pontuacao.componentes).toHaveLength(4)
    expect(
      (resposta.body.linhaDoTempo as { texto: string }[]).map((evento) => evento.texto),
    ).toEqual(expect.arrayContaining(['Proposta criada', 'Proposta aceita', 'Retirada escolhida']))
    expect(resposta.body.conversa).toEqual([])
  })

  it('CA-10 · conexão inexistente responde 404 com a mensagem da spec', async () => {
    // Arrange
    const admin = await criar('admin')
    const cookie = await sessaoDe(admin.email)

    // Act
    const resposta = await servidor()
      .get('/admin/conexoes/7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f')
      .set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body.mensagem).toBe('Conexão não encontrada.')
  })
})
