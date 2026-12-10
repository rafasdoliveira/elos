import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { VERSAO_DOS_TERMOS } from '../src/compartilhado/termos.js'

// Precisa do PostgreSQL no ar (pnpm banco). A BrasilAPI é a fronteira: o fetch é falso.
// CNPJs e e-mails fictícios, apagados antes e depois (SPEC-004)
const DOMINIO = '@instituicoes-e2e.elos.test'

const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

let cnpjs = 0

// CNPJ fictício com os dígitos verificadores certos, um por teste, para o índice único
function novoCnpj(): string {
  cnpjs += 1
  const base = `77${String(cnpjs).padStart(6, '0')}0001`
  const digito = (parcial: string, pesos: number[]) => {
    const resto = parcial.split('').reduce((t, c, i) => t + Number(c) * (pesos[i] ?? 0), 0) % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const pesos = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  const primeiro = digito(base, pesos)
  return `${base}${primeiro}${digito(base + primeiro, [6, ...pesos])}`
}

function respostaDaBrasilApi(natureza = 3999, situacao = 'ATIVA'): Response {
  return new Response(
    JSON.stringify({
      razao_social: 'ASSOCIACAO E2E',
      descricao_situacao_cadastral: situacao,
      codigo_natureza_juridica: natureza,
      logradouro: 'RUA EXEMPLO',
      numero: '200',
      bairro: 'CENTRO',
      municipio: 'FORTALEZA',
      uf: 'CE',
      cep: '60000000',
      ddd_telefone_1: '8530000000',
      email: 'socio@exemplo.com.br',
      qsa: [{ nome_socio: 'FULANO DE TAL' }],
    }),
    { status: 200 },
  )
}

function cadastro(cnpj: string, nome: string, dados: Record<string, unknown> = {}) {
  return {
    cnpj,
    frente: 'alimentacao',
    responsavel: 'Maria Exemplo',
    email: `${nome}${DOMINIO}`,
    senha: 'senha-bem-longa',
    aceiteDosTermos: true,
    ...dados,
  }
}

async function criarApp(semLimite: boolean): Promise<INestApplication<App>> {
  let construtor = Test.createTestingModule({ imports: [AppModule] })
  if (semLimite)
    construtor = construtor.overrideProvider(ThrottlerStorage).useValue(limiteDesligado)
  const app = (await construtor.compile()).createNestApplication<INestApplication<App>>()
  await app.init()
  return app
}

async function limpar(app: INestApplication<App>): Promise<void> {
  await app.get(PrismaService).conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
}

describe('Cadastro da instituição (e2e)', () => {
  let app: INestApplication<App>
  let fetchFalso: ReturnType<typeof vi.fn>

  function servidor() {
    return request(app.getHttpServer())
  }

  function conta(nome: string) {
    return app.get(PrismaService).conta.findUnique({
      where: { email: `${nome}${DOMINIO}` },
      include: { instituicao: true },
    })
  }

  beforeAll(async () => {
    app = await criarApp(true)
    await limpar(app)
  })

  beforeEach(() => {
    fetchFalso = vi.fn().mockResolvedValue(respostaDaBrasilApi())
    vi.stubGlobal('fetch', fetchFalso)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  afterAll(async () => {
    await limpar(app)
    await app.close()
  })

  it('CA-3 · GET /cnpj para instituição devolve natureza-recusada fora da tabela', async () => {
    // Arrange
    fetchFalso.mockResolvedValue(respostaDaBrasilApi(2062))

    // Act
    const resposta = await servidor().get(`/cnpj/${novoCnpj()}?para=instituicao`)

    // Assert
    expect(resposta.body).toEqual({ resultado: 'natureza-recusada' })
  })

  it('CA-3 · POST /instituicoes recusa a natureza fora da tabela com 422 e a mensagem', async () => {
    // Arrange
    fetchFalso.mockResolvedValue(respostaDaBrasilApi(2062))

    // Act
    const resposta = await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca3'))

    // Assert
    expect(resposta.status).toBe(422)
    expect(resposta.body).toMatchObject({
      mensagem:
        'Este CNPJ não é de associação, fundação ou organização religiosa. Só essas entidades sem fins lucrativos podem se cadastrar como instituição.',
    })
  })

  it('CA-4 · GET /cnpj para instituição devolve a razão social e o endereço', async () => {
    // Act
    const resposta = await servidor().get(`/cnpj/${novoCnpj()}?para=instituicao`)

    // Assert
    expect(resposta.body).toEqual({
      resultado: 'ativo',
      razaoSocial: 'ASSOCIACAO E2E',
      endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
    })
  })

  it('CA-6 · POST /instituicoes recusa o CNPJ inexistente com 422', async () => {
    // Arrange
    fetchFalso.mockResolvedValue(new Response('{}', { status: 404 }))

    // Act
    const resposta = await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca6'))

    // Assert
    expect(resposta.status).toBe(422)
  })

  it('CA-7 · POST /instituicoes recusa o CNPJ inativo com 422', async () => {
    // Arrange
    fetchFalso.mockResolvedValue(respostaDaBrasilApi(3999, 'BAIXADA'))

    // Act
    const resposta = await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca7'))

    // Assert
    expect(resposta.status).toBe(422)
  })

  it('CA-8 · recusa com 409 o CNPJ já cadastrado como doador', async () => {
    // Arrange
    const cnpj = novoCnpj()
    await servidor()
      .post('/doadores')
      .send({ ...cadastro(cnpj, 'ca8-doador'), frente: undefined })

    // Act
    const resposta = await servidor().post('/instituicoes').send(cadastro(cnpj, 'ca8'))

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.',
    })
  })

  it('CA-8 · GET /cnpj para instituição devolve já cadastrado ao CNPJ de outra instituição', async () => {
    // Arrange
    const cnpj = novoCnpj()
    await servidor().post('/instituicoes').send(cadastro(cnpj, 'ca8-consulta'))

    // Act
    const resposta = await servidor().get(`/cnpj/${cnpj}?para=instituicao`)

    // Assert
    expect(resposta.body).toEqual({ resultado: 'ja-cadastrado' })
  })

  it('CA-9 · GET /cnpj de doador devolve já cadastrado ao CNPJ de uma instituição', async () => {
    // Arrange
    const cnpj = novoCnpj()
    await servidor().post('/instituicoes').send(cadastro(cnpj, 'ca9-consulta'))

    // Act
    const resposta = await servidor().get(`/cnpj/${cnpj}`)

    // Assert
    expect(resposta.body).toEqual({ resultado: 'ja-cadastrado' })
  })

  it('CA-9 · POST /doadores responde 409 ao CNPJ de uma instituição', async () => {
    // Arrange
    const cnpj = novoCnpj()
    await servidor().post('/instituicoes').send(cadastro(cnpj, 'ca9-envio'))

    // Act
    const resposta = await servidor()
      .post('/doadores')
      .send({ ...cadastro(cnpj, 'ca9-doador'), frente: undefined })

    // Assert
    expect(resposta.status).toBe(409)
  })

  it('CA-11 · POST /instituicoes sem a frente responde 400', async () => {
    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(cadastro(novoCnpj(), 'ca11', { frente: undefined }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-12 · POST /instituicoes de saúde sem o responsável técnico responde 400', async () => {
    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(cadastro(novoCnpj(), 'ca12', { frente: 'saude' }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-13 · aceita o responsável técnico fora da saúde, sem gravá-lo', async () => {
    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(
        cadastro(novoCnpj(), 'ca13', {
          frente: 'assistencia-social',
          responsavelTecnico: 'Joana Exemplo',
          registroNoConselho: 'CRF-CE 12345',
        }),
      )

    // Assert
    expect(resposta.status).toBe(201)
    expect((await conta('ca13'))?.instituicao).toMatchObject({
      frente: 'assistencia_social',
      responsavelTecnico: null,
      registroNoConselho: null,
    })
  })

  it('CA-15 · cria a conta de instituição pendente, com a frente e o responsável técnico', async () => {
    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(
        cadastro(novoCnpj(), 'ca15', {
          frente: 'saude',
          responsavelTecnico: 'Joana Exemplo',
          registroNoConselho: 'CRF-CE 12345',
        }),
      )

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toEqual({ razaoSocial: 'ASSOCIACAO E2E', consulta: 'feita' })
    expect(await conta('ca15')).toMatchObject({
      perfil: 'instituicao',
      situacao: 'pendente',
      emailConfirmadoEm: null,
      instituicao: {
        frente: 'saude',
        responsavelTecnico: 'Joana Exemplo',
        registroNoConselho: 'CRF-CE 12345',
      },
    })
  })

  it('CA-17 · POST /instituicoes sem o aceite responde 400', async () => {
    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(cadastro(novoCnpj(), 'ca17', { aceiteDosTermos: false }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-17 · com o aceite, a conta guarda a data e a versão dos termos', async () => {
    // Act
    await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca17-aceite'))

    // Assert
    const gravada = await conta('ca17-aceite')
    expect(gravada?.termosAceitosEm).toBeInstanceOf(Date)
    expect(gravada?.versaoDosTermos).toBe(VERSAO_DOS_TERMOS)
  })

  it('CA-18 · POST /instituicoes com a senha curta responde 400', async () => {
    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(cadastro(novoCnpj(), 'ca18', { senha: 'curta' }))

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-19 · POST /instituicoes com o e-mail de outra conta responde 409', async () => {
    // Arrange
    await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca19'))

    // Act
    const resposta = await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca19'))

    // Assert
    expect(resposta.status).toBe(409)
  })

  it('CA-20 · não grava sócios, telefone nem e-mail da BrasilAPI, e a senha fica em argon2id', async () => {
    // Act
    await servidor().post('/instituicoes').send(cadastro(novoCnpj(), 'ca20'))

    // Assert
    const gravada = await conta('ca20')
    expect(JSON.stringify(gravada)).not.toMatch(/FULANO|socio@|8530000000|senha-bem-longa/)
    expect(gravada?.senhaHash).toMatch(/^\$argon2id\$/)
  })

  it('CA-22 · com a BrasilAPI fora, grava a consulta pendente e responde a hora da nova tentativa', async () => {
    // Arrange
    fetchFalso.mockResolvedValue(new Response('{}', { status: 503 }))

    // Act
    const resposta = await servidor()
      .post('/instituicoes')
      .send(
        cadastro(novoCnpj(), 'ca22', {
          razaoSocial: 'Associação Exemplo',
          endereco: 'Rua Exemplo, 200',
        }),
      )

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toMatchObject({ consulta: 'pendente' })
    expect((await conta('ca22'))?.instituicao?.consulta).toBe('pendente')
  })
})

describe('Limite de cadastros por IP (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    app = await criarApp(false)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaDaBrasilApi()))
  })

  afterAll(async () => {
    vi.unstubAllGlobals()
    await limpar(app)
    await app.close()
  })

  it('CA-26 · soma os cadastros de doador e de instituição e responde 429 ao sexto', async () => {
    // Arrange
    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer())
        .post('/doadores')
        .send({ ...cadastro(novoCnpj(), `ca26-d${i}`), frente: undefined, aceiteDosTermos: false })
    }
    for (let i = 0; i < 2; i++) {
      await request(app.getHttpServer())
        .post('/instituicoes')
        .send(cadastro(novoCnpj(), `ca26-i${i}`, { aceiteDosTermos: false }))
    }

    // Act
    const resposta = await request(app.getHttpServer())
      .post('/instituicoes')
      .send(cadastro(novoCnpj(), 'ca26'))

    // Assert
    expect(resposta.status).toBe(429)
    expect(resposta.body).toMatchObject({
      mensagem: 'Muitas tentativas. Tente de novo em alguns minutos.',
    })
  })
})
