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
import { InstituicoesService } from '../src/modulos/instituicoes/instituicoes.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). O e-mail e a BrasilAPI são a fronteira. Contas
// fictícias, apagadas antes e depois (SPEC-005)
const DOMINIO = '@cadastros-instituicao-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const MOTIVO = 'Registro no conselho não confere'

const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

type Frente = 'alimentacao' | 'saude' | 'assistencia_social'

let app: INestApplication<App>
let prisma: PrismaService
let senhaHash: string
let cnpjs = 0
let cookieDoAdmin: string
let idDoAdmin: string
const caixa = new EmailFalso()

function servidor() {
  return request(app.getHttpServer())
}

// CNPJ fictício com os dígitos verificadores certos, um por conta, para o índice único
function novoCnpj(): string {
  cnpjs += 1
  const base = `66${String(cnpjs).padStart(6, '0')}0001`
  const digito = (parcial: string, pesos: number[]) => {
    const resto = parcial.split('').reduce((t, c, i) => t + Number(c) * (pesos[i] ?? 0), 0) % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const pesos = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const primeiro = digito(base, pesos)
  return `${base}${primeiro}${digito(base + primeiro, [6, ...pesos])}`
}

async function criarInstituicao(
  nome: string,
  dados: {
    frente?: Frente
    confirmado?: boolean
    consulta?: 'feita' | 'pendente'
    proximaTentativa?: Date
    criadaEm?: Date
  } = {},
): Promise<string> {
  const consulta = dados.consulta ?? 'feita'
  const frente = dados.frente ?? 'saude'
  const conta = await prisma.conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil: 'instituicao',
      situacao: 'pendente',
      emailConfirmadoEm: dados.confirmado === false ? null : new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
      criadaEm: dados.criadaEm ?? new Date(),
      instituicao: {
        create: {
          cnpj: novoCnpj(),
          razaoSocial: `ASSOCIACAO ${nome.toUpperCase()}`,
          responsavel: 'Maria Exemplo',
          endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
          cep: '60000000',
          frente,
          responsavelTecnico: frente === 'saude' ? 'Joana Exemplo' : null,
          registroNoConselho: frente === 'saude' ? 'CRF-CE 12345' : null,
          consulta,
          situacaoCadastral: consulta === 'feita' ? 'ATIVA' : null,
          codigoNaturezaJuridica: consulta === 'feita' ? '3999' : null,
          consultadoEm: consulta === 'feita' ? new Date() : null,
          proximaTentativa:
            consulta === 'pendente'
              ? (dados.proximaTentativa ?? new Date(Date.now() + 30 * 60 * 1000))
              : null,
        },
      },
    },
  })
  return conta.id
}

async function criarDoador(nome: string, criadaEm: Date): Promise<string> {
  const conta = await prisma.conta.create({
    data: {
      email: `${nome}${DOMINIO}`,
      senhaHash,
      perfil: 'empresa',
      situacao: 'pendente',
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
      criadaEm,
      doador: {
        create: {
          cnpj: novoCnpj(),
          razaoSocial: 'PADARIA EXEMPLO LTDA',
          responsavel: 'Maria Exemplo',
          endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
          consulta: 'feita',
          situacaoCadastral: 'ATIVA',
          consultadoEm: new Date(),
        },
      },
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

function aprovar(id: string) {
  return servidor().post(`/cadastros/${id}/aprovacao`).set('Cookie', cookieDoAdmin)
}

function recusar(id: string) {
  return servidor()
    .post(`/cadastros/${id}/recusa`)
    .set('Cookie', cookieDoAdmin)
    .send({ motivo: MOTIVO })
}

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
  const admin = await prisma.conta.create({
    data: {
      email: `admin${DOMINIO}`,
      senhaHash,
      perfil: 'admin',
      situacao: 'aprovada',
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
    },
  })
  idDoAdmin = admin.id
  cookieDoAdmin = await sessaoDe('admin')
})

beforeEach(() => {
  caixa.limpar()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Fila com instituições (e2e)', () => {
  it('CA-1 · lista doador e instituição, a instituição mais antiga antes, com o tipo', async () => {
    // Arrange
    const instituicao = await criarInstituicao('ca1', {
      criadaEm: new Date('2026-01-01T12:00:00Z'),
    })
    const doador = await criarDoador('ca1-doador', new Date('2026-01-01T13:00:00Z'))

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDoAdmin)

    // Assert
    const fila = resposta.body as { id: string; tipo: string }[]
    const posicao = (id: string) => fila.findIndex((cadastro) => cadastro.id === id)
    expect(posicao(instituicao)).toBeGreaterThanOrEqual(0)
    expect(posicao(instituicao)).toBeLessThan(posicao(doador))
    expect(fila[posicao(instituicao)]?.tipo).toBe('instituicao')
    expect(fila[posicao(doador)]?.tipo).toBe('doador')
  })

  it('CA-2 · a linha da instituição traz a frente', async () => {
    // Arrange
    const id = await criarInstituicao('ca2', { frente: 'assistencia_social' })

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDoAdmin)

    // Assert
    const linha = (resposta.body as { id: string; frente: string }[]).find((c) => c.id === id)
    expect(linha?.frente).toBe('assistencia-social')
  })

  it('CA-3 · a instituição com o e-mail não confirmado fica fora da fila', async () => {
    // Arrange
    const id = await criarInstituicao('ca3-fila', { confirmado: false })

    // Act
    const resposta = await servidor().get('/cadastros/pendentes').set('Cookie', cookieDoAdmin)

    // Assert
    expect((resposta.body as { id: string }[]).map((c) => c.id)).not.toContain(id)
  })

  it('CA-3 · a instituição com o e-mail não confirmado responde 404 pelo id', async () => {
    // Arrange
    const id = await criarInstituicao('ca3-id', { confirmado: false })

    // Act
    const resposta = await servidor().get(`/cadastros/${id}`).set('Cookie', cookieDoAdmin)

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Cadastro não encontrado.' })
  })
})

describe('Conferência e decisão da instituição (e2e)', () => {
  it('CA-5 · o detalhe da saúde traz a frente, a natureza e o responsável técnico', async () => {
    // Arrange
    const id = await criarInstituicao('ca5')

    // Act
    const resposta = await servidor().get(`/cadastros/${id}`).set('Cookie', cookieDoAdmin)

    // Assert
    expect(resposta.body).toMatchObject({
      tipo: 'instituicao',
      frente: 'saude',
      codigoNaturezaJuridica: '3999',
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })
  })

  it('CA-6 · aprovar a instituição responde 204 e grava a decisão com o admin', async () => {
    // Arrange
    const id = await criarInstituicao('ca6')

    // Act
    const resposta = await aprovar(id)

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(204)
    expect(conta).toMatchObject({ situacao: 'aprovada', decididaPor: idDoAdmin })
    expect(conta.decididaEm).toBeInstanceOf(Date)
    expect(caixa.enviados).toHaveLength(1)
  })

  it('CA-7 · depois da aprovação, a instituição entra', async () => {
    // Arrange
    const id = await criarInstituicao('ca7')
    await aprovar(id)

    // Act
    const resposta = await entrar('ca7')

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ perfil: 'instituicao' })
  })

  it('CA-8 · aprovar com a consulta pendente responde 409 e a conta continua pendente', async () => {
    // Arrange
    const id = await criarInstituicao('ca8', { consulta: 'pendente' })

    // Act
    const resposta = await aprovar(id)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'A consulta do CNPJ ainda não foi feita. Aprove depois dela.',
    })
    expect((await prisma.conta.findUniqueOrThrow({ where: { id } })).situacao).toBe('pendente')
  })

  it('CA-9 · recusar a instituição responde 204 e grava o motivo e o admin', async () => {
    // Arrange
    const id = await criarInstituicao('ca9')

    // Act
    const resposta = await recusar(id)

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({ where: { id } })
    expect(resposta.status).toBe(204)
    expect(conta).toMatchObject({
      situacao: 'recusada',
      motivoDaRecusa: MOTIVO,
      decididaPor: idDoAdmin,
    })
  })

  it('CA-10 · depois da recusa, entrar responde 403 com o motivo', async () => {
    // Arrange
    const id = await criarInstituicao('ca10')
    await recusar(id)

    // Act
    const resposta = await entrar('ca10')

    // Assert
    expect(resposta.status).toBe(403)
    expect(resposta.body).toMatchObject({
      mensagem: `Seu cadastro não foi aprovado. Motivo: ${MOTIVO}`,
    })
  })

  it('CA-12 · decidir uma instituição já analisada responde 409 sem e-mail', async () => {
    // Arrange
    const id = await criarInstituicao('ca12')
    await aprovar(id)
    caixa.limpar()

    // Act
    const resposta = await recusar(id)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Este cadastro já foi analisado.' })
    expect((await prisma.conta.findUniqueOrThrow({ where: { id } })).situacao).toBe('aprovada')
    expect(caixa.enviados).toHaveLength(0)
  })

  it('CA-13 · recusada pelo admin com a consulta pendente, a nova tentativa não refaz a consulta', async () => {
    // Arrange
    const fetchFalso = vi.fn().mockResolvedValue(new Response('{}', { status: 503 }))
    vi.stubGlobal('fetch', fetchFalso)
    const id = await criarInstituicao('ca13', {
      consulta: 'pendente',
      proximaTentativa: new Date(Date.now() - 60 * 1000),
    })
    await recusar(id)

    // Act
    await app.get(InstituicoesService).tentarConsultasPendentes()

    // Assert
    const conta = await prisma.conta.findUniqueOrThrow({
      where: { id },
      include: { instituicao: true },
    })
    // Outros cadastros pendentes do banco local podem ser consultados: só este não pode
    const consultados = fetchFalso.mock.calls.map(([url]) => String(url))
    expect(consultados.some((url) => url.includes(conta.instituicao?.cnpj ?? '?'))).toBe(false)
    expect(conta).toMatchObject({
      situacao: 'recusada',
      motivoDaRecusa: MOTIVO,
      decididaPor: idDoAdmin,
    })
  })
})
