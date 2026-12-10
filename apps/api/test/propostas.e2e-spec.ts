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

// SPEC-012: retirada pelo código, depois do aceite e da escolha da retirada (SPEC-019, CA-9)
async function aceita(): Promise<Cenario & { cookieDoDoador: string; codigo: string }> {
  const c = await proposta()
  await aceitar(c, 60)
  await servidor().post(`/propostas/${c.propostaId}/retirada/escolha`).set('Cookie', c.cookie)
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

// SPEC-013: a conversa da retirada, entre o aceite e a retirada
const BLOQUEADA =
  'Mensagem não enviada: não compartilhe telefone, e-mail, CNPJ ou links. Combine só o dia e o horário.'

function daInstituicao(c: Cenario, cookie = c.cookie) {
  const caminho = `/propostas/${c.propostaId}/mensagens`
  return {
    ler: () => servidor().get(caminho).set('Cookie', cookie),
    enviar: (texto: unknown) => servidor().post(caminho).set('Cookie', cookie).send({ texto }),
  }
}

function doDoador(ofertaId: string, cookie: string) {
  const caminho = `/ofertas/${ofertaId}/mensagens`
  return {
    ler: () => servidor().get(caminho).set('Cookie', cookie),
    enviar: (texto: unknown) => servidor().post(caminho).set('Cookie', cookie).send({ texto }),
  }
}

describe('Mensagens: conversa (e2e, SPEC-013)', () => {
  it('CA-3 · a conversa nova vem vazia para os dois lados', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const [daInst, doDoad] = await Promise.all([
      daInstituicao(c).ler(),
      doDoador(c.ofertaId, c.cookieDoDoador).ler(),
    ])

    // Assert
    expect([daInst.status, daInst.body, doDoad.status, doDoad.body]).toEqual([200, [], 200, []])
  })

  it('CA-4 · a instituição envia, a api responde 201 e o doador vê a mensagem como da instituição', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await daInstituicao(c).enviar('  Posso buscar amanhã às 14h30? ')

    // Assert
    expect(resposta.status).toBe(201)
    const conversa = await doDoador(c.ofertaId, c.cookieDoDoador).ler()
    expect(conversa.body).toEqual([
      expect.objectContaining({ autor: 'instituicao', texto: 'Posso buscar amanhã às 14h30?' }),
    ])
  })

  it('CA-6 · cada mensagem traz só o id, o autor, o texto, a data e as marcas da denúncia, as mais antigas primeiro', async () => {
    // Arrange
    const c = await aceita()
    await daInstituicao(c).enviar('Posso amanhã às 14h30?')
    await doDoador(c.ofertaId, c.cookieDoDoador).enviar('Pode ser às 15h')

    // Act
    const resposta = await daInstituicao(c).ler()

    // Assert
    expect((resposta.body as { autor: string }[]).map((m) => m.autor)).toEqual([
      'instituicao',
      'doador',
    ])
    for (const mensagem of resposta.body as object[]) {
      expect(Object.keys(mensagem).sort()).toEqual([
        'autor',
        'denunciada',
        'enviadaEm',
        'id',
        'removida',
        'texto',
      ])
    }
  })
})

describe('Mensagens: bloqueio (e2e, SPEC-013)', () => {
  it.each([
    ['me liga no (85) 99876-5432'],
    ['contato@padaria.com.br'],
    ['12.345.678/0001-90'],
    ['https://exemplo.com'],
    ['padaria.com.br'],
  ])('CA-9 · "%s" enviado direto à api responde 422 e não grava', async (texto) => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await doDoador(c.ofertaId, c.cookieDoDoador).enviar(texto)

    // Assert
    expect(resposta.status).toBe(422)
    expect(resposta.body).toMatchObject({ mensagem: BLOQUEADA })
    expect(await prisma.mensagem.count({ where: { propostaId: c.propostaId } })).toBe(0)
  })

  it.each([['amanhã às 14h30'], ['dia 12/12 entre 9 e 10']])(
    'CA-10 · "%s" não é bloqueado',
    async (texto) => {
      // Arrange
      const c = await aceita()

      // Act
      const resposta = await daInstituicao(c).enviar(texto)

      // Assert
      expect(resposta.status).toBe(201)
    },
  )

  it.each([[''], ['   '], ['a'.repeat(501)], [42]])('CA-11 · %j responde 400', async (texto) => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await daInstituicao(c).enviar(texto)

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({
      mensagem: 'Escreva a mensagem, com até 500 caracteres.',
    })
  })
})

describe('Mensagens: quando a conversa vale (e2e, SPEC-013)', () => {
  it('CA-12 · proposta pendente responde 409 para a instituição', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await daInstituicao(c).ler()

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Não há retirada a combinar para esta doação.',
    })
  })

  it('CA-12 · proposta recusada responde 409 também no envio', async () => {
    // Arrange
    const c = await proposta()
    await recusar(c)

    // Act
    const resposta = await daInstituicao(c).enviar('amanhã às 14h30')

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Não há retirada a combinar para esta doação.',
    })
  })

  it('CA-12 · oferta disponível responde 409 para o doador', async () => {
    // Arrange
    const c = await proposta()
    await recusar(c)
    const { doador: dono } = await prisma.oferta.findUniqueOrThrow({
      where: { id: c.ofertaId },
      select: { doador: { select: { conta: { select: { email: true } } } } },
    })

    // Act
    const resposta = await doDoador(c.ofertaId, await sessaoDe(dono.conta.email)).ler()

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Não há retirada a combinar para esta doação.',
    })
  })

  it('CA-13 · depois da retirada, responde 409 e as mensagens continuam guardadas', async () => {
    // Arrange
    const c = await aceita()
    await daInstituicao(c).enviar('amanhã às 14h30')
    await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)

    // Act
    const resposta = await doDoador(c.ofertaId, c.cookieDoDoador).enviar('obrigado')

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'A retirada já foi concluída.' })
    expect(await prisma.mensagem.count({ where: { propostaId: c.propostaId } })).toBe(1)
  })
})

describe('Mensagens: erros e permissões (e2e, SPEC-013)', () => {
  it('CA-14 · proposta de outra instituição responde 404', async () => {
    // Arrange
    const c = await aceita()
    const outra = await sessaoDe((await instituicao()).email)

    // Act
    const resposta = await daInstituicao(c, outra).ler()

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Proposta não encontrada.' })
  })

  it('CA-14 · oferta de outro doador responde 404', async () => {
    // Arrange
    const c = await aceita()
    const outro = await sessaoDe((await doador()).email)

    // Act
    const resposta = await doDoador(c.ofertaId, outro).enviar('amanhã às 14h30')

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toMatchObject({ mensagem: 'Oferta não encontrada.' })
  })

  it.each([
    ['doador nas rotas da proposta', 'proposta', 'doador', 403],
    ['instituição nas rotas da oferta', 'oferta', 'instituicao', 403],
    ['admin na proposta', 'proposta', 'admin', 403],
    ['admin na oferta', 'oferta', 'admin', 403],
    ['sem sessão', 'proposta', 'ninguem', 401],
  ])('CA-15 · %s recebe %i', async (_quem, rota, perfil, status) => {
    // Arrange
    const c = await aceita()
    const cookie =
      perfil === 'doador'
        ? c.cookieDoDoador
        : perfil === 'instituicao'
          ? c.cookie
          : perfil === 'admin'
            ? await sessaoDe(await admin())
            : ''
    const lado = rota === 'proposta' ? daInstituicao(c, cookie) : doDoador(c.ofertaId, cookie)

    // Act
    const resposta = await lado.ler()

    // Assert
    expect(resposta.status).toBe(status)
  })
})

// SPEC-014 e SPEC-015: o impacto conta a doação concluída pela retirada
async function concluida(): Promise<Cenario & { cookieDoDoador: string }> {
  const c = await aceita()
  await retirar(c.ofertaId, c.codigo, c.cookieDoDoador)
  return c
}

describe('Impacto da plataforma (e2e, SPEC-014)', () => {
  it('CA-12 · sem sessão, responde 200', async () => {
    // Act
    const resposta = await servidor().get('/impacto')

    // Assert
    expect(resposta.status).toBe(200)
  })

  it('CA-10 · traz só os dois períodos e a hora do cálculo, sem id de ninguém', async () => {
    // Arrange
    await concluida()

    // Act
    const resposta = await servidor().get('/impacto')

    // Assert
    expect(Object.keys(resposta.body as object).sort()).toEqual(['atualizadoEm', 'mes', 'total'])
    for (const periodo of [resposta.body.mes, resposta.body.total] as object[]) {
      expect(
        Object.keys(periodo).every((chave) =>
          ['emFormacao', 'doacoes', 'instituicoes', 'doadores', 'categorias'].includes(chave),
        ),
      ).toBe(true)
    }
    expect(JSON.stringify(resposta.body)).not.toMatch(/Id"|cnpj|endereco|cep/i)
  })
})

describe('Impacto do doador (e2e, SPEC-015)', () => {
  it('CA-1 e CA-2 · a doação concluída conta no mês e no total, com os kg', async () => {
    // Arrange
    const c = await concluida()

    // Act
    const resposta = await servidor().get('/impacto/doador').set('Cookie', c.cookieDoDoador)

    // Assert
    const periodo = { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 10 }] }
    expect(resposta.body).toEqual({ mes: periodo, total: periodo })
  })

  it('CA-3 · a oferta aceita e não retirada não conta', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await servidor().get('/impacto/doador').set('Cookie', c.cookieDoDoador)

    // Assert
    expect(resposta.body).toEqual({
      mes: { doacoes: 0, categorias: [] },
      total: { doacoes: 0, categorias: [] },
    })
  })

  it('CA-5 · as doações de outro doador não entram', async () => {
    // Arrange
    await concluida()
    const outro = await sessaoDe((await doador()).email)

    // Act
    const resposta = await servidor().get('/impacto/doador').set('Cookie', outro)

    // Assert
    expect(resposta.body).toMatchObject({ total: { doacoes: 0 } })
  })

  it.each([
    ['instituição', 403],
    ['admin', 403],
    ['sem sessão', 401],
  ])('CA-7 · %s recebe %i', async (quem, status) => {
    // Arrange
    const c = await proposta()
    const cookie =
      quem === 'instituição' ? c.cookie : quem === 'admin' ? await sessaoDe(await admin()) : ''

    // Act
    const resposta = await servidor().get('/impacto/doador').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(status)
  })
})

describe('O que a instituição recebeu (e2e, SPEC-016)', () => {
  it('CA-2 · uma doação retirada conta como uma no mês e no total, com os kg', async () => {
    // Arrange
    const c = await concluida()

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', c.cookie)

    // Assert
    const periodo = { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 10 }] }
    expect(resposta.body).toEqual({ mes: periodo, total: periodo })
  })

  it('CA-3 · a proposta aceita e ainda não retirada não conta', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', c.cookie)

    // Assert
    expect(resposta.body).toEqual({
      mes: { doacoes: 0, categorias: [] },
      total: { doacoes: 0, categorias: [] },
    })
  })

  it('CA-5 · as doações recebidas por outra instituição não entram', async () => {
    // Arrange
    await concluida()
    const outra = await sessaoDe((await instituicao()).email)

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', outra)

    // Assert
    expect(resposta.body).toMatchObject({ total: { doacoes: 0 } })
  })

  it('CA-5 · a proposta recusada pela instituição não entra', async () => {
    // Arrange
    const c = await proposta()
    await recusar(c)

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', c.cookie)

    // Assert
    expect(resposta.body).toMatchObject({ total: { doacoes: 0 } })
  })

  it('CA-5 · a proposta expirada não entra', async () => {
    // Arrange
    const c = await proposta()
    await prisma.proposta.update({
      where: { id: c.propostaId },
      data: { situacao: 'expirada', expiradaEm: new Date() },
    })

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', c.cookie)

    // Assert
    expect(resposta.body).toMatchObject({ total: { doacoes: 0 } })
  })

  it('CA-6 · traz só os dois períodos, sem nada do doador', async () => {
    // Arrange
    const c = await concluida()

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', c.cookie)

    // Assert
    expect(Object.keys(resposta.body as object).sort()).toEqual(['mes', 'total'])
    for (const periodo of [resposta.body.mes, resposta.body.total] as object[]) {
      expect(Object.keys(periodo).sort()).toEqual(['categorias', 'doacoes'])
    }
    expect(JSON.stringify(resposta.body)).not.toMatch(/Id"|doador|cnpj|endereco|cep/i)
  })

  it.each([
    ['doador', 403],
    ['admin', 403],
    ['sem sessão', 401],
  ])('CA-7 · %s recebe %i', async (quem, status) => {
    // Arrange
    const c = await aceita()
    const cookie =
      quem === 'doador' ? c.cookieDoDoador : quem === 'admin' ? await sessaoDe(await admin()) : ''

    // Act
    const resposta = await servidor().get('/impacto/instituicao').set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(status)
  })
})

describe('Minhas ofertas sem a instituição (e2e, SPEC-020)', () => {
  const CAMPOS_DA_SPEC_008 = ['categoria', 'id', 'itens', 'modo', 'produto', 'situacao', 'validade']

  it.each([
    ['conectada', aceita],
    ['concluida', concluida],
  ] as const)(
    'CA-4 · a oferta %s traz só os campos da SPEC-008, sem nada da instituição',
    async (situacao, cenario) => {
      // Arrange
      const c = await cenario()

      // Act
      const resposta = await servidor().get('/ofertas').set('Cookie', c.cookieDoDoador)

      // Assert
      expect(resposta.status).toBe(200)
      expect(resposta.body).toHaveLength(1)
      const [oferta] = resposta.body as Record<string, unknown>[]
      expect(oferta).toMatchObject({ id: c.ofertaId, situacao })
      expect(Object.keys(oferta as object).sort()).toEqual(CAMPOS_DA_SPEC_008)
      const texto = JSON.stringify(resposta.body)
      expect(texto).not.toContain(c.necessidadeId)
      expect(texto).not.toContain(c.propostaId)
      expect(texto).not.toMatch(/instituicao|cnpj|endereco|frente/i)
    },
  )
})
