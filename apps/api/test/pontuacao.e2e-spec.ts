import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { VALORES_INICIAIS_DA_PONTUACAO, hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { ConexoesService } from '../src/modulos/conexoes/conexoes.service.js'
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias e a configuração da pontuação,
// apagadas antes de cada teste e no fim: a configuração vale para o banco inteiro (SPEC-021)
const DOMINIO = '@pontuacao-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const UMA_HORA = 60 * 60 * 1000
const UM_DIA = 24 * UMA_HORA
const AJUSTADOS = { prioridade: 40, urgencia: 20, proximidade: 20, equidade: 20 }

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
  return `84${String(numero).padStart(6, '0')}000100`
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

async function criar(perfil: 'empresa' | 'instituicao' | 'admin', cep = '60110-100') {
  const dados = conta(perfil)
  const empresa = {
    razaoSocial: 'EXEMPLO LTDA',
    responsavel: 'Maria Exemplo',
    consulta: 'feita' as const,
  }
  const endereco = 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE'
  const criada = await prisma.conta.create({
    data: {
      ...dados,
      ...(perfil === 'empresa' && {
        doador: { create: { ...empresa, cnpj: cnpj(), endereco, cep: '60110-200' } },
      }),
      ...(perfil === 'instituicao' && {
        instituicao: { create: { ...empresa, cnpj: cnpj(), endereco, cep, frente: 'alimentacao' } },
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

async function sessaoDeAdmin(): Promise<{ cookie: string; id: string; email: string }> {
  const admin = await criar('admin')
  return { cookie: await sessaoDe(admin.email), id: admin.id, email: admin.email }
}

function salvar(cookie: string, dados: Record<string, unknown>) {
  return servidor()
    .put('/pontuacao')
    .set('Cookie', cookie)
    .send({ ...VALORES_INICIAIS_DA_PONTUACAO, versao: null, ...dados })
}

// Uma oferta perecível (validade amanhã) e uma necessidade, e a proposta que a rodada cria
async function propor(cepDaInstituicao = '60110-100'): Promise<string | null> {
  const doador = await criar('empresa')
  const instituicao = await criar('instituicao', cepDaInstituicao)
  const { id: ofertaId } = await prisma.oferta.create({
    data: {
      doadorId: doador.doador?.id ?? '',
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
  await prisma.necessidade.create({
    data: {
      instituicaoId: instituicao.instituicao?.id ?? '',
      descricao: 'Arroz',
      categoria: 'alimentos',
      quantidade: 60,
      unidade: 'pacotes',
      prioridade: 'alta',
    },
  })
  return conexoes.propor(ofertaId, new Date())
}

async function limpar() {
  await prisma.configuracaoDaPontuacao.deleteMany()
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

describe('Ver e salvar (e2e)', () => {
  it('CA-1 · sem mudança, responde os valores iniciais, sem versão', async () => {
    // Arrange
    const { cookie } = await sessaoDeAdmin()

    // Act
    const resposta = await servidor().get('/pontuacao').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ ...VALORES_INICIAIS_DA_PONTUACAO, versao: null })
  })

  it('CA-2 · salva uma versão nova com quem salvou e quando', async () => {
    // Arrange
    const admin = await sessaoDeAdmin()
    const antes = Date.now()

    // Act
    const resposta = await salvar(admin.cookie, { pesos: AJUSTADOS })

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toMatchObject({ pesos: AJUSTADOS, versao: expect.any(String) as string })
    const gravada = await prisma.configuracaoDaPontuacao.findFirstOrThrow()
    expect(gravada).toMatchObject({ pesoPrioridade: 40, alteradaPorId: admin.id })
    expect(gravada.criadaEm.getTime()).toBeGreaterThanOrEqual(antes - 1000)
  })

  it.each([
    ['CA-3', 'os pesos que somam 95', { pesos: { ...AJUSTADOS, prioridade: 35 } }],
    ['CA-5', 'o prazo para perecíveis de 1 hora', { prazoPereciveisHoras: 1 }],
    ['CA-5', 'o prazo para as demais de 73 horas', { prazoDemaisHoras: 73 }],
    ['CA-6', '6 dígitos do CEP', { digitosDoCep: 6 }],
  ])('%s · %s responde 400 e não grava', async (_criterio, _caso, dados) => {
    // Arrange
    const { cookie } = await sessaoDeAdmin()

    // Act
    const resposta = await salvar(cookie, dados)

    // Assert
    expect(resposta.status).toBe(400)
    expect(await prisma.configuracaoDaPontuacao.count()).toBe(0)
  })

  it('CA-7 · salvar a partir da versão que já mudou responde 409 e não grava', async () => {
    // Arrange
    const { cookie } = await sessaoDeAdmin()
    await salvar(cookie, { pesos: AJUSTADOS })

    // Act
    const resposta = await salvar(cookie, { digitosDoCep: 3, versao: null })

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'A configuração mudou enquanto você editava. Confira os valores novos.',
    })
    expect(await prisma.configuracaoDaPontuacao.count()).toBe(1)
  })
})

describe('Efeito nas conexões (e2e)', () => {
  it('CA-8 · a proposta seguinte usa os pesos salvos, e a pendente fica como estava', async () => {
    // Arrange
    const anterior = await propor()
    const antes = await prisma.proposta.findUniqueOrThrow({ where: { id: anterior ?? '' } })
    const { cookie } = await sessaoDeAdmin()
    await salvar(cookie, { pesos: AJUSTADOS })

    // Act
    const seguinte = await propor()

    // Assert
    const antiga = await prisma.proposta.findUniqueOrThrow({ where: { id: anterior ?? '' } })
    const nova = await prisma.proposta.findUniqueOrThrow({ where: { id: seguinte ?? '' } })
    expect(antiga).toMatchObject({
      pesos: VALORES_INICIAIS_DA_PONTUACAO.pesos,
      pontuacao: antes.pontuacao,
      prazo: antes.prazo,
    })
    expect(nova.pesos).toEqual(AJUSTADOS)
    const { prioridade, urgencia, proximidade, equidade } = nova
    expect(nova.pontuacao).toBe(
      Math.round((40 * prioridade + 20 * urgencia + 20 * proximidade + 20 * equidade) / 100),
    )
  })

  it('CA-9 · a proposta perecível seguinte recebe o prazo salvo, e a pendente mantém 2 horas', async () => {
    // Arrange
    const anterior = await propor()
    const { cookie } = await sessaoDeAdmin()
    await salvar(cookie, { prazoPereciveisHoras: 6 })

    // Act
    const seguinte = await propor()

    // Assert
    const duracao = async (id: string | null) => {
      const p = await prisma.proposta.findUniqueOrThrow({ where: { id: id ?? '' } })
      return Math.round((p.prazo.getTime() - p.criadaEm.getTime()) / UMA_HORA)
    }
    expect(await duracao(anterior)).toBe(2)
    expect(await duracao(seguinte)).toBe(6)
  })

  it('CA-10 · com 3 dígitos do CEP, a necessidade com só 2 iguais não recebe proposta', async () => {
    // Arrange
    const { cookie } = await sessaoDeAdmin()
    await salvar(cookie, { digitosDoCep: 3 })

    // Act
    await propor('60990-100')

    // Assert
    // Pela necessidade do teste: com dados do pnpm dev no banco, a oferta pode ir para outra
    const doTeste = await prisma.proposta.count({
      where: { necessidade: { instituicao: { conta: { email: { endsWith: DOMINIO } } } } },
    })
    expect(doTeste).toBe(0)
  })
})

describe('Histórico (e2e)', () => {
  it('CA-11 · traz a mudança mais recente primeiro, com o e-mail e só os campos mudados', async () => {
    // Arrange
    const admin = await sessaoDeAdmin()
    const primeira = await salvar(admin.cookie, { pesos: AJUSTADOS })
    await salvar(admin.cookie, {
      pesos: AJUSTADOS,
      digitosDoCep: 3,
      versao: (primeira.body as { versao: string }).versao,
    })

    // Act
    const resposta = await servidor().get('/pontuacao/historico').set('Cookie', admin.cookie)

    // Assert
    expect(resposta.body).toEqual([
      expect.objectContaining({
        email: admin.email,
        campos: [{ campo: 'digitosDoCep', de: 2, para: 3 }],
      }),
      expect.objectContaining({
        email: admin.email,
        campos: [
          { campo: 'prioridade', de: 30, para: 40 },
          { campo: 'urgencia', de: 25, para: 20 },
          { campo: 'equidade', de: 25, para: 20 },
        ],
      }),
    ])
  })

  it('CA-12 · sem mudança, o histórico é vazio', async () => {
    // Arrange
    const { cookie } = await sessaoDeAdmin()

    // Act
    const resposta = await servidor().get('/pontuacao/historico').set('Cookie', cookie)

    // Assert
    expect(resposta.body).toEqual([])
  })
})

describe('Acesso (e2e)', () => {
  const ROTAS = [
    ['GET /pontuacao', (cookie: string) => servidor().get('/pontuacao').set('Cookie', cookie)],
    ['PUT /pontuacao', (cookie: string) => salvar(cookie, { pesos: AJUSTADOS })],
    [
      'GET /pontuacao/historico',
      (cookie: string) => servidor().get('/pontuacao/historico').set('Cookie', cookie),
    ],
  ] as const

  it.each(
    (['empresa', 'instituicao'] as const).flatMap((perfil) =>
      ROTAS.map(([rota, chamar]) => [perfil, rota, chamar] as const),
    ),
  )('CA-14 · a sessão de %s recebe 403 em %s', async (perfil, _rota, chamar) => {
    // Arrange
    const cookie = await sessaoDe((await criar(perfil)).email)

    // Act
    const resposta = await chamar(cookie)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it.each(ROTAS)('CA-14 · sem sessão, %s recebe 401', async (_rota, chamar) => {
    // Act
    const resposta = await chamar('')

    // Assert
    expect(resposta.status).toBe(401)
  })
})
