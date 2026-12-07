import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'

// Precisa do PostgreSQL no ar (pnpm banco). A BrasilAPI é a fronteira: o fetch é falso.
// CNPJs e e-mails fictícios, apagados antes e depois
const DOMINIO = '@e2e.prato-cheio.test'

function respostaDaBrasilApi(situacao: string): Response {
  return new Response(
    JSON.stringify({
      razao_social: 'PADARIA E2E LTDA',
      descricao_situacao_cadastral: situacao,
      codigo_natureza_juridica: 2062,
      logradouro: 'RUA EXEMPLO',
      numero: '100',
      bairro: 'CENTRO',
      municipio: 'FORTALEZA',
      uf: 'CE',
      cep: '60000000',
      qsa: [{ nome_socio: 'FULANO DE TAL' }],
    }),
    { status: 200 },
  )
}

function cadastro(cnpj: string, email: string) {
  return {
    cnpj,
    responsavel: 'Maria Exemplo',
    email: `${email}${DOMINIO}`,
    senha: 'senha-bem-longa',
    aceiteDosTermos: true,
  }
}

async function criarApp(): Promise<INestApplication<App>> {
  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile()
  const app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  return app
}

async function limpar(app: INestApplication<App>): Promise<void> {
  await app.get(PrismaService).conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
}

describe('Cadastro do doador (e2e)', () => {
  let app: INestApplication<App>
  let fetchFalso: ReturnType<typeof vi.fn>

  beforeAll(async () => {
    app = await criarApp()
    await limpar(app)
  })

  beforeEach(() => {
    fetchFalso = vi.fn().mockResolvedValue(respostaDaBrasilApi('ATIVA'))
    vi.stubGlobal('fetch', fetchFalso)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  afterAll(async () => {
    await limpar(app)
    await app.close()
  })

  it('CA-1 · GET /cnpj devolve razão social e endereço do CNPJ ativo', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/cnpj/99.000.001/0001-01')

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({
      resultado: 'ativo',
      razaoSocial: 'PADARIA E2E LTDA',
      endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
    })
  })

  it('CA-2 · GET /cnpj recusa o dígito verificador errado sem chamar a BrasilAPI', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/cnpj/99000001000102')

    // Assert
    expect(resposta.status).toBe(400)
    expect(fetchFalso).not.toHaveBeenCalled()
  })

  it('CA-7 · POST /doadores cria a conta empresa pendente e responde 201', async () => {
    // Act
    const resposta = await request(app.getHttpServer())
      .post('/doadores')
      .send(cadastro('99000002000148', 'ca7'))

    // Assert
    expect(resposta.status).toBe(201)
    expect(resposta.body).toEqual({ razaoSocial: 'PADARIA E2E LTDA', consulta: 'feita' })
    const conta = await app
      .get(PrismaService)
      .conta.findUnique({ where: { email: `ca7${DOMINIO}` }, include: { doador: true } })
    expect(conta).toMatchObject({
      perfil: 'empresa',
      situacao: 'pendente',
      emailConfirmadoEm: null,
    })
    expect(conta?.doador?.cnpj).toBe('99000002000148')
  })

  it('CA-5 · POST /doadores responde 409 ao CNPJ que já tem cadastro', async () => {
    // Arrange
    await request(app.getHttpServer()).post('/doadores').send(cadastro('99000003000192', 'ca5a'))

    // Act
    const resposta = await request(app.getHttpServer())
      .post('/doadores')
      .send(cadastro('99000003000192', 'ca5b'))

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body.mensagem).toBe(
      'Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.',
    )
  })

  it('CA-4 · POST /doadores responde 422 ao CNPJ baixado', async () => {
    // Arrange
    fetchFalso.mockResolvedValue(respostaDaBrasilApi('BAIXADA'))

    // Act
    const resposta = await request(app.getHttpServer())
      .post('/doadores')
      .send(cadastro('99000004000137', 'ca4'))

    // Assert
    expect(resposta.status).toBe(422)
  })

  it('CA-9 · POST /doadores responde 400 sem o aceite dos termos', async () => {
    // Act
    const resposta = await request(app.getHttpServer())
      .post('/doadores')
      .send({ ...cadastro('99000005000181', 'ca9'), aceiteDosTermos: false })

    // Assert
    expect(resposta.status).toBe(400)
  })
})

describe('Limite de tentativas do cadastro (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    app = await criarApp()
    await limpar(app)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaDaBrasilApi('ATIVA')))
  })

  afterAll(async () => {
    vi.unstubAllGlobals()
    await limpar(app)
    await app.close()
  })

  it('CA-18 · responde 429 ao sexto cadastro do mesmo IP na mesma hora', async () => {
    // Arrange
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/doadores')
        .send({ ...cadastro('99000006000126', `ca18-${i}`), aceiteDosTermos: false })
    }

    // Act
    const resposta = await request(app.getHttpServer())
      .post('/doadores')
      .send(cadastro('99000007000170', 'ca18'))

    // Assert
    expect(resposta.status).toBe(429)
    expect(resposta.body.mensagem).toBe('Muitas tentativas. Tente de novo em alguns minutos.')
  })

  it('CA-19 · responde 429 à 11.ª consulta de CNPJ do mesmo IP no mesmo minuto, sem chamar a BrasilAPI', async () => {
    // Arrange
    const fetchFalso = vi.fn().mockResolvedValue(respostaDaBrasilApi('ATIVA'))
    vi.stubGlobal('fetch', fetchFalso)
    for (let i = 0; i < 10; i++) {
      await request(app.getHttpServer()).get('/cnpj/99000001000101')
    }
    fetchFalso.mockClear()

    // Act
    const resposta = await request(app.getHttpServer()).get('/cnpj/99000001000101')

    // Assert
    expect(resposta.status).toBe(429)
    expect(fetchFalso).not.toHaveBeenCalled()
  })
})
