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
// (SPEC-011). A rodada olha o banco inteiro: os arquivos e2e rodam um de cada vez
const DOMINIO = '@propostas-e2e.elos.test'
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
  return `83${String(numero).padStart(6, '0')}000100`
}

function conta(perfil: 'empresa' | 'instituicao' | 'admin') {
  return {
    email: `${perfil}${numero + 1}${DOMINIO}`,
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

function aceitar(c: Cenario, atendido: unknown, cookie = c.cookie) {
  return servidor()
    .post(`/propostas/${c.propostaId}/aceite`)
    .set('Cookie', cookie)
    .send({ atendido })
}

function recusar(c: Cenario, cookie = c.cookie) {
  return servidor().post(`/propostas/${c.propostaId}/recusa`).set('Cookie', cookie)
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

beforeEach(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Ver propostas (e2e)', () => {
  it('CA-1 · lista a proposta pendente com o produto, a categoria, a situação e o prazo', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await servidor().get('/propostas').set('Cookie', c.cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual([
      {
        id: c.propostaId,
        produto: 'Arroz',
        categoria: 'alimentos',
        situacao: 'pendente',
        prazo: expect.any(String) as string,
      },
    ])
  })

  it('CA-4 · o detalhe traz os itens, a validade, a distância e quanto falta na necessidade', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await servidor().get(`/propostas/${c.propostaId}`).set('Cookie', c.cookie)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toMatchObject({
      itens: 1,
      validade: dia(1),
      distancia: 'Muito perto',
      necessidade: { descricao: 'Arroz', falta: 60, unidade: 'pacotes' },
    })
  })

  it('CA-5 · o detalhe explica a pontuação, componente por componente', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await servidor().get(`/propostas/${c.propostaId}`).set('Cookie', c.cookie)

    // Assert
    const corpo = resposta.body as { pontuacao: number; componentes: { nome: string }[] }
    expect(typeof corpo.pontuacao).toBe('number')
    expect(corpo.componentes.map((componente) => componente.nome)).toEqual([
      'Prioridade',
      'Urgência',
      'Proximidade',
      'Equidade',
    ])
  })

  it.each([['/propostas'], ['/propostas/:id']])(
    'CA-6 · %s não traz dado do doador',
    async (caminho) => {
      // Arrange
      const c = await proposta()

      // Act
      const resposta = await servidor()
        .get(caminho.replace(':id', c.propostaId))
        .set('Cookie', c.cookie)

      // Assert
      const texto = JSON.stringify(resposta.body)
      for (const dado of [
        'PADARIA',
        'Maria',
        'RUA EXEMPLO, 100',
        '60110-200',
        'Retirar',
        'doador',
      ]) {
        expect(texto).not.toContain(dado)
      }
    },
  )
})

describe('Aceitar (e2e)', () => {
  it('CA-7 · aceitar tudo o que falta atende a necessidade e conecta a oferta', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await aceitar(c, 60)

    // Assert
    expect(resposta.status).toBe(204)
    expect(await prisma.proposta.findUnique({ where: { id: c.propostaId } })).toMatchObject({
      situacao: 'aceita',
    })
    expect(await prisma.necessidade.findUnique({ where: { id: c.necessidadeId } })).toMatchObject({
      situacao: 'atendida',
      atendido: 60,
    })
    expect(await prisma.oferta.findUnique({ where: { id: c.ofertaId } })).toMatchObject({
      situacao: 'conectada',
    })
  })

  it('CA-8 · aceitar parte deixa a necessidade aberta com o que foi atendido', async () => {
    // Arrange
    const c = await proposta()

    // Act
    await aceitar(c, 40)

    // Assert
    expect(await prisma.necessidade.findUnique({ where: { id: c.necessidadeId } })).toMatchObject({
      situacao: 'aberta',
      atendido: 40,
    })
  })

  it.each([[''], [0], [-1], [61], ['abc']])(
    'CA-9 · recusa o aceite com %s e não grava nada',
    async (atendido) => {
      // Arrange
      const c = await proposta()

      // Act
      const resposta = await aceitar(c, atendido)

      // Assert
      expect(resposta.status).toBe(400)
      expect(resposta.body).toMatchObject({ mensagem: 'Informe um número de 1 a 60.' })
      expect(await prisma.proposta.findUnique({ where: { id: c.propostaId } })).toMatchObject({
        situacao: 'pendente',
      })
    },
  )

  it('CA-10 · a doação aceita conta na equidade da próxima rodada', async () => {
    // Arrange
    const c = await proposta()
    await aceitar(c, 40)
    const { id: doadorId } = await doador()
    const { id: outraOferta } = await prisma.oferta.create({
      data: {
        doadorId,
        produto: 'Feijão',
        categoria: 'alimentos',
        validade: new Date(`${dia(1)}T00:00:00Z`),
        modo: 'moto',
      },
      select: { id: true },
    })

    // Act
    const nova = await conexoes.propor(outraOferta, new Date())

    // Assert
    expect(await prisma.proposta.findUnique({ where: { id: nova ?? '' } })).toMatchObject({
      diasSemDoacao: 0,
      aceitasEm30Dias: 1,
    })
  })

  it('CA-11 · a oferta conectada aparece para o doador como conectada', async () => {
    // Arrange
    const c = await proposta()
    await aceitar(c, 60)
    const oferta = await prisma.oferta.findUnique({
      where: { id: c.ofertaId },
      select: { doador: { select: { conta: { select: { email: true } } } } },
    })
    const cookieDoDoador = await sessaoDe(oferta?.doador.conta.email ?? '')

    // Act
    const resposta = await servidor().get('/ofertas').set('Cookie', cookieDoDoador)

    // Assert
    expect(resposta.body).toEqual([expect.objectContaining({ situacao: 'conectada' })])
  })
})

describe('Recusar (e2e)', () => {
  it('CA-12 · recusar devolve a necessidade e a oferta, que não volta a esta instituição', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await recusar(c)

    // Assert
    expect(resposta.status).toBe(204)
    expect(await prisma.proposta.findUnique({ where: { id: c.propostaId } })).toMatchObject({
      situacao: 'recusada',
    })
    expect(await prisma.necessidade.findUnique({ where: { id: c.necessidadeId } })).toMatchObject({
      situacao: 'aberta',
    })
    expect(await prisma.oferta.findUnique({ where: { id: c.ofertaId } })).toMatchObject({
      situacao: 'disponivel',
    })
    expect(await conexoes.propor(c.ofertaId, new Date())).toBeNull()
  })

  it('CA-13 · recusar não entra na equidade', async () => {
    // Arrange
    const c = await proposta()
    await recusar(c)
    const { id: doadorId } = await doador()
    const { id: outraOferta } = await prisma.oferta.create({
      data: {
        doadorId,
        produto: 'Feijão',
        categoria: 'alimentos',
        validade: new Date(`${dia(1)}T00:00:00Z`),
        modo: 'moto',
      },
      select: { id: true },
    })

    // Act
    const nova = await conexoes.propor(outraOferta, new Date())

    // Assert
    expect(await prisma.proposta.findUnique({ where: { id: nova ?? '' } })).toMatchObject({
      diasSemDoacao: null,
      aceitasEm30Dias: 0,
    })
  })
})

describe('Erros e permissões (e2e)', () => {
  it.each([['aceite'], ['recusa']])(
    'CA-14 · %s de proposta já respondida responde 409',
    async (acao) => {
      // Arrange
      const c = await proposta()
      await recusar(c)

      // Act
      const resposta = await servidor()
        .post(`/propostas/${c.propostaId}/${acao}`)
        .set('Cookie', c.cookie)
        .send({ atendido: 10 })

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({
        mensagem: 'Esta proposta não está mais aguardando resposta.',
      })
    },
  )

  it('CA-15 · aceite depois do prazo responde 409', async () => {
    // Arrange
    const c = await proposta()
    await prisma.proposta.update({
      where: { id: c.propostaId },
      data: { prazo: new Date(Date.now() - 1000) },
    })

    // Act
    const resposta = await aceitar(c, 10)

    // Assert
    expect(resposta.status).toBe(409)
  })

  it.each([
    ['GET', ''],
    ['POST', '/aceite'],
    ['POST', '/recusa'],
  ])('CA-16 · %s%s de proposta de outra instituição responde 404', async (metodo, caminho) => {
    // Arrange
    const c = await proposta()
    const outra = await sessaoDe((await instituicao()).email)

    // Act
    const resposta = await servidor()
      [metodo === 'GET' ? 'get' : 'post'](`/propostas/${c.propostaId}${caminho}`)
      .set('Cookie', outra)
      .send({ atendido: 10 })

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Proposta não encontrada.' })
  })

  it.each([
    ['doador', 403],
    ['admin', 403],
    ['sem sessão', 401],
  ])('CA-17 · %s recebe %i', async (quem, status) => {
    // Arrange
    const cookie =
      quem === 'doador'
        ? await sessaoDe((await doador()).email)
        : quem === 'admin'
          ? await sessaoDe(await admin())
          : ''

    // Act
    const resposta = await servidor().get('/propostas').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(status)
  })
})

// SPEC-012: retirada pelo código, depois do aceite
async function aceita(): Promise<Cenario & { cookieDoDoador: string; codigo: string }> {
  const c = await proposta()
  await aceitar(c, 60)
  const oferta = await prisma.oferta.findUnique({
    where: { id: c.ofertaId },
    select: { doador: { select: { conta: { select: { email: true } } } } },
  })
  const { codigoDeRetirada } = await prisma.proposta.findUniqueOrThrow({
    where: { id: c.propostaId },
  })
  return {
    ...c,
    cookieDoDoador: await sessaoDe(oferta?.doador.conta.email ?? ''),
    codigo: codigoDeRetirada ?? '',
  }
}

function retirar(ofertaId: string, codigo: unknown, cookie: string) {
  return servidor().post(`/ofertas/${ofertaId}/retirada`).set('Cookie', cookie).send({ codigo })
}

function detalheDa(c: Cenario) {
  return servidor().get(`/propostas/${c.propostaId}`).set('Cookie', c.cookie)
}

describe('Retirada: endereço e código (e2e, SPEC-012)', () => {
  it('CA-2 · a proposta aceita traz o endereço e o código, e nada mais do doador', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await detalheDa(c)

    // Assert
    expect(resposta.body).toMatchObject({
      enderecoDeRetirada: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
      codigoDeRetirada: c.codigo,
    })
    const texto = JSON.stringify(resposta.body)
    for (const dado of ['PADARIA', 'Maria', '60110-200', 'Retirar até']) {
      expect(texto).not.toContain(dado)
    }
  })

  it('CA-3 · a proposta pendente não traz o endereço nem o código', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await detalheDa(c)

    // Assert
    expect(resposta.body).not.toHaveProperty('enderecoDeRetirada')
    expect(resposta.body).not.toHaveProperty('codigoDeRetirada')
  })

  it('CA-4 · o código tem 6 caracteres do alfabeto sem 0, O, 1, I e L', async () => {
    // Act
    const { codigo } = await aceita()

    // Assert
    expect(codigo).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/)
  })
})

describe('Retirada: confirmar (e2e, SPEC-012)', () => {
  it('CA-6 · o código certo, em minúsculas e com espaços, conclui a doação', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await retirar(c.ofertaId, ` ${c.codigo.toLowerCase()} `, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(204)
    expect(await prisma.oferta.findUnique({ where: { id: c.ofertaId } })).toMatchObject({
      situacao: 'concluida',
    })
    const gravada = await prisma.proposta.findUniqueOrThrow({ where: { id: c.propostaId } })
    expect(gravada.retiradaEm).toBeInstanceOf(Date)
  })

  it('CA-7 · o código errado responde 422 sem dizer de quem seria', async () => {
    // Arrange
    const c = await aceita()
    const errado = c.codigo === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA'

    // Act
    const resposta = await retirar(c.ofertaId, errado, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(422)
    expect(resposta.body).toMatchObject({
      mensagem: 'Código não confere. Confira com quem veio buscar.',
    })
  })

  it.each([[''], ['K7M2Q'], ['K7M2QXA']])('CA-8 · "%s" responde 400', async (codigo) => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await retirar(c.ofertaId, codigo, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: 'Informe o código de 6 caracteres.' })
  })

  it('CA-9 · depois de 5 erros na hora, a sexta tentativa, mesmo certa, responde 429', async () => {
    // Arrange
    const c = await aceita()
    await prisma.proposta.update({
      where: { id: c.propostaId },
      data: { errosDeRetirada: 5, errosDeRetiradaDesde: new Date(Date.now() - 60 * 1000) },
    })

    // Act
    const resposta = await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(429)
  })

  it('CA-10 · depois da retirada, a instituição vê só a data, sem endereço nem código', async () => {
    // Arrange
    const c = await aceita()
    await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)

    // Act
    const resposta = await detalheDa(c)

    // Assert
    expect(resposta.body).toHaveProperty('retiradaEm')
    expect(resposta.body).not.toHaveProperty('enderecoDeRetirada')
    expect(resposta.body).not.toHaveProperty('codigoDeRetirada')
  })

  it('CA-11 · a lista da instituição traz a data da retirada', async () => {
    // Arrange
    const c = await aceita()
    await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)

    // Act
    const resposta = await servidor().get('/propostas').set('Cookie', c.cookie)

    // Assert
    expect(resposta.body).toEqual([
      expect.objectContaining({ retiradaEm: expect.any(String) as string }),
    ])
  })

  it('CA-12 · oferta já concluída responde 409', async () => {
    // Arrange
    const c = await aceita()
    await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)

    // Act
    const resposta = await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'Esta oferta não está aguardando retirada.' })
  })

  it('CA-13 · oferta de outro doador responde 404', async () => {
    // Arrange
    const c = await aceita()
    const outro = await sessaoDe((await doador()).email)

    // Act
    const resposta = await retirar(c.ofertaId, c.codigo, outro)

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Oferta não encontrada.' })
  })

  it.each([
    ['instituição', 403],
    ['admin', 403],
    ['sem sessão', 401],
  ])('CA-14 · %s recebe %i', async (quem, status) => {
    // Arrange
    const c = await aceita()
    const cookie =
      quem === 'instituição' ? c.cookie : quem === 'admin' ? await sessaoDe(await admin()) : ''

    // Act
    const resposta = await retirar(c.ofertaId, c.codigo, cookie)

    // Assert
    expect(resposta.status).toBe(status)
  })
})
