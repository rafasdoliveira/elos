import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { MockInstance } from 'vitest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import {
  CotacaoVencida,
  EntregasIndisponivel,
  ServicoDeEntregas,
} from '../src/compartilhado/entregas/servico-de-entregas.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { ConexoesService } from '../src/modulos/conexoes/conexoes.service.js'
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'

// SPEC-019: entrega ou retirada depois do aceite. Precisa do PostgreSQL no ar (pnpm banco); o
// serviço de entregas não sobe aqui: cotar e pedir são trocados, o token é o do vitest.config.e2e
const DOMINIO = '@entregas-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const TOKEN = 'token-de-servico-so-dos-testes-e2e-da-api'
const UM_DIA = 24 * 60 * 60 * 1000
const COTACAO = '3c1f9e7d-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

let app: INestApplication<App>
let prisma: PrismaService
let conexoes: ConexoesService
let entregas: ServicoDeEntregas
let cotarNoServico: MockInstance<ServicoDeEntregas['cotar']>
let pedirAoServico: MockInstance<ServicoDeEntregas['pedir']>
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

function conta(perfil: 'empresa' | 'instituicao') {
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

// O cookie acesso tem Path=/api, que o supertest não manda para /propostas: vai no cabeçalho
async function sessaoDe(email: string): Promise<string> {
  const resposta = await servidor().post('/auth/entrar').send({ email, senha: SENHA })
  const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
  return (linhas.find((linha) => linha.startsWith('acesso=')) ?? '').split(';')[0] ?? ''
}

interface Cenario {
  propostaId: string
  ofertaId: string
  cookie: string
  cookieDoDoador: string
}

interface Opcoes {
  modo?: 'moto' | 'carro' | 'retirada'
  refrigerado?: boolean
  telefoneParaColeta?: string | null
  cepDaInstituicao?: string | null
}

// Uma oferta e uma necessidade de 60 pacotes; a rodada da SPEC-010 cria a proposta pendente
async function proposta(opcoes: Opcoes = {}): Promise<Cenario> {
  const doador = conta('empresa')
  const criado = await prisma.conta.create({
    data: {
      ...doador,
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
  const inst = conta('instituicao')
  const criada = await prisma.conta.create({
    data: {
      ...inst,
      instituicao: {
        create: {
          cnpj: cnpj(),
          razaoSocial: 'ASSOCIACAO EXEMPLO',
          responsavel: 'Joana Exemplo',
          endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
          cep: opcoes.cepDaInstituicao === undefined ? '60110-100' : opcoes.cepDaInstituicao,
          frente: 'alimentacao',
          consulta: 'feita',
        },
      },
    },
    select: { instituicao: { select: { id: true } } },
  })
  const { id: ofertaId } = await prisma.oferta.create({
    data: {
      doadorId: criado.doador?.id ?? '',
      produto: 'Arroz',
      categoria: 'alimentos',
      validade: new Date(`${dia(1)}T00:00:00Z`),
      modo: opcoes.modo ?? 'moto',
      telefoneParaColeta:
        opcoes.telefoneParaColeta === undefined ? '(85) 90000-0001' : opcoes.telefoneParaColeta,
      itens: {
        create: {
          quantidade: 10,
          pesoDaUnidade: 1,
          comprimento: 10,
          largura: 10,
          altura: 10,
          fragil: false,
          refrigerado: opcoes.refrigerado ?? false,
        },
      },
    },
    select: { id: true },
  })
  await prisma.necessidade.create({
    data: {
      instituicaoId: criada.instituicao?.id ?? '',
      descricao: 'Arroz',
      categoria: 'alimentos',
      quantidade: 60,
      unidade: 'pacotes',
      prioridade: 'alta',
    },
  })
  const propostaId = (await conexoes.propor(ofertaId, new Date())) ?? ''
  return {
    propostaId,
    ofertaId,
    cookie: await sessaoDe(inst.email),
    cookieDoDoador: await sessaoDe(doador.email),
  }
}

async function aceita(opcoes: Opcoes = {}): Promise<Cenario> {
  const c = await proposta(opcoes)
  await servidor()
    .post(`/propostas/${c.propostaId}/aceite`)
    .set('Cookie', c.cookie)
    .send({ atendido: 60 })
  return c
}

function buscar(c: Cenario) {
  return servidor().get(`/propostas/${c.propostaId}`).set('Cookie', c.cookie)
}

function cotar(c: Cenario, cookie = c.cookie) {
  return servidor().get(`/propostas/${c.propostaId}/cotacao`).set('Cookie', cookie)
}

function pedir(c: Cenario, telefone: unknown = '(85) 90000-0002') {
  return servidor()
    .post(`/propostas/${c.propostaId}/entrega`)
    .set('Cookie', c.cookie)
    .send({ cotacao: COTACAO, telefone })
}

function escolherRetirada(c: Cenario) {
  return servidor().post(`/propostas/${c.propostaId}/retirada/escolha`).set('Cookie', c.cookie)
}

// Token vazio: o aviso sai sem o cabeçalho authorization
function avisar(evento: Record<string, unknown>, token = TOKEN) {
  const chamada = servidor().post('/interno/entregas/eventos')
  if (token) chamada.set('Authorization', `Bearer ${token}`)
  return chamada.send(evento)
}

async function comEntrega(): Promise<Cenario> {
  const c = await aceita()
  await pedir(c)
  return c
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
  entregas = app.get(ServicoDeEntregas)
})

beforeEach(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  vi.restoreAllMocks()
  cotarNoServico = vi.spyOn(entregas, 'cotar').mockResolvedValue({
    id: COTACAO,
    veiculo: 'moto',
    distanciaEmKm: 3.2,
    valorEmCentavos: 1308,
    prazoEmMinutos: 40,
    validaAte: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  })
  pedirAoServico = vi.spyOn(entregas, 'pedir').mockImplementation((corpo) =>
    Promise.resolve({
      referencia: corpo.referencia,
      codigo: 'ENT-7K2M',
      veiculo: 'moto',
      valorEmCentavos: 1308,
      situacao: 'recebido',
    }),
  )
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Entrega ou retirada (e2e, SPEC-019)', () => {
  it('CA-1 · a proposta aceita de moto ainda sem escolha não traz endereço nem código', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await buscar(c)

    // Assert
    expect(resposta.body).not.toHaveProperty('enderecoDeRetirada')
    expect(resposta.body).not.toHaveProperty('codigoDeRetirada')
    expect(resposta.body).not.toHaveProperty('chegada')
    expect(resposta.body).not.toHaveProperty('semEntrega')
  })

  it('CA-1 · a cotação traz o veículo, o valor e o prazo', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await cotar(c)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({
      disponivel: true,
      cotacao: COTACAO,
      veiculo: 'moto',
      valorEmCentavos: 1308,
      prazoEmMinutos: 40,
    })
  })

  it('CA-2 · a oferta refrigerada já vai para a retirada, com endereço e código, e o motivo', async () => {
    // Arrange
    const c = await aceita({ modo: 'retirada', refrigerado: true, telefoneParaColeta: null })

    // Act
    const resposta = await buscar(c)

    // Assert
    expect(resposta.body).toMatchObject({
      chegada: 'retirada',
      semEntrega: 'refrigerado',
      enderecoDeRetirada: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
    })
    expect(resposta.body.codigoDeRetirada).toMatch(/^[A-Z2-9]{6}$/)
  })

  it('CA-3 · sem o CEP da instituição, a cotação responde que só a retirada vale', async () => {
    // Arrange
    const c = await aceita({ cepDaInstituicao: null })

    // Act
    const resposta = await cotar(c)

    // Assert
    expect(resposta.body).toEqual({ disponivel: false, motivo: 'dados' })
  })

  // A mensagem de erro 5xx é sempre a genérica (filtro global): o texto do CA-4 é do web
  it('CA-4 · com o serviço fora, a cotação responde 503', async () => {
    // Arrange
    const c = await aceita()
    cotarNoServico.mockRejectedValueOnce(new EntregasIndisponivel())

    // Act
    const resposta = await cotar(c)

    // Assert
    expect(resposta.status).toBe(503)
  })

  it('CA-6 · o pedido grava a entrega, e a proposta traz o código, a situação e o valor', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const pedido = await pedir(c)
    const resposta = await buscar(c)

    // Assert
    expect(pedido.status).toBe(204)
    expect(resposta.body).toMatchObject({
      chegada: 'entrega',
      entrega: { codigo: 'ENT-7K2M', situacao: 'recebido', valorEmCentavos: 1308 },
    })
    expect(resposta.body).not.toHaveProperty('enderecoDeRetirada')
    expect(resposta.body).not.toHaveProperty('codigoDeRetirada')
  })

  it('CA-7 · o telefone sem DDD responde 400 com a mensagem', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await pedir(c, '9000-0002')

    // Assert
    expect(resposta.status).toBe(400)
    expect(pedirAoServico).not.toHaveBeenCalled()
  })

  it('CA-8 · a cotação vencida responde 409 e nada é gravado', async () => {
    // Arrange
    const c = await aceita()
    pedirAoServico.mockRejectedValueOnce(new CotacaoVencida())

    // Act
    const resposta = await pedir(c)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'A cotação venceu. Confira o novo valor e confirme de novo.',
    })
    const gravada = await prisma.proposta.findUniqueOrThrow({ where: { id: c.propostaId } })
    expect(gravada.chegada).toBeNull()
  })

  it('CA-9 · a escolha da retirada mostra o endereço e o código da SPEC-012', async () => {
    // Arrange
    const c = await aceita()
    await escolherRetirada(c)

    // Act
    const resposta = await buscar(c)

    // Assert
    expect(resposta.body).toMatchObject({
      chegada: 'retirada',
      enderecoDeRetirada: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
    })
    expect(resposta.body.codigoDeRetirada).toMatch(/^[A-Z2-9]{6}$/)
  })

  it('CA-10 · com a entrega pedida, escolher a retirada responde 409', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const resposta = await escolherRetirada(c)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({ mensagem: 'A forma de chegada já foi escolhida.' })
  })

  it('CA-11 · o serviço recebe só endereço, CEP e contato de cada ponta, e os itens', async () => {
    // Arrange
    const c = await aceita()

    // Act
    await pedir(c)

    // Assert
    expect(pedirAoServico).toHaveBeenCalledWith({
      referencia: c.propostaId,
      cotacao: COTACAO,
      coleta: {
        endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
        cep: '60110-200',
        contato: '(85) 90000-0001',
      },
      entrega: {
        endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
        cep: '60110-100',
        contato: '(85) 90000-0002',
      },
      itens: { volumes: 10, pesoEmKg: 10, volumeEmM3: 0.01 },
    })
  })

  it('CA-12 · a oferta de moto publicada sem telefone responde 400', async () => {
    // Arrange
    const c = await proposta()

    // Act
    const resposta = await servidor()
      .post('/ofertas')
      .set('Cookie', c.cookieDoDoador)
      .send({
        produto: 'Pão francês',
        categoria: 'alimentos',
        validade: dia(1),
        itens: [
          {
            quantidade: 1,
            pesoDaUnidade: 1,
            comprimento: 10,
            largura: 10,
            altura: 10,
            fragil: false,
            refrigerado: false,
          },
        ],
      })

    // Assert
    expect(resposta.status).toBe(400)
  })

  it('CA-13 · o doador vê o código da entrega na oferta, e nada da instituição', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const resposta = await servidor().get('/ofertas').set('Cookie', c.cookieDoDoador)

    // Assert
    expect(resposta.body).toEqual([
      expect.objectContaining({ id: c.ofertaId, codigoDaEntrega: 'ENT-7K2M' }),
    ])
    expect(JSON.stringify(resposta.body)).not.toContain('ASSOCIACAO')
  })

  it('CA-14 · o aviso de entregue conclui a proposta e a oferta, e conta no impacto', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const resposta = await avisar({
      referencia: c.propostaId,
      codigo: 'ENT-7K2M',
      situacao: 'entregue',
      em: new Date().toISOString(),
    })

    // Assert
    expect(resposta.status).toBe(204)
    const oferta = await prisma.oferta.findUniqueOrThrow({ where: { id: c.ofertaId } })
    expect(oferta.situacao).toBe('concluida')
    const proposta = await buscar(c)
    expect(proposta.body).toHaveProperty('entregueEm')
    const impacto = await servidor().get('/impacto/instituicao').set('Cookie', c.cookie)
    expect(impacto.body.total).toMatchObject({ doacoes: 1 })
  })

  it('CA-15 · o aviso sem token responde 401 e não muda nada', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const resposta = await avisar(
      {
        referencia: c.propostaId,
        codigo: 'ENT-7K2M',
        situacao: 'entregue',
        em: new Date().toISOString(),
      },
      '',
    )

    // Assert
    expect(resposta.status).toBe(401)
    const oferta = await prisma.oferta.findUniqueOrThrow({ where: { id: c.ofertaId } })
    expect(oferta.situacao).toBe('conectada')
  })

  it('CA-15 · o aviso sem token e com o corpo inválido responde 401, não 400', async () => {
    // Act
    const resposta = await avisar({}, '')

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-15 · o aviso com outro token responde 401', async () => {
    // Act
    const resposta = await avisar(
      {
        referencia: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
        codigo: 'ENT-7K2M',
        situacao: 'entregue',
        em: new Date().toISOString(),
      },
      'outro-token-de-servico-com-mais-de-32-caracteres',
    )

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-16 · a equidade é a mesma para quem recebeu por entrega e por retirada', async () => {
    // Arrange
    const porEntrega = await comEntrega()
    const porRetirada = await aceita()
    await escolherRetirada(porRetirada)
    const instituicoes = await prisma.proposta.findMany({
      where: { id: { in: [porEntrega.propostaId, porRetirada.propostaId] } },
      select: {
        necessidade: { select: { instituicaoId: true } },
        oferta: { select: { doadorId: true } },
      },
    })
    const doadorId = instituicoes[0]?.oferta.doadorId ?? ''
    for (const { necessidade } of instituicoes) {
      await prisma.necessidade.create({
        data: {
          instituicaoId: necessidade.instituicaoId,
          descricao: 'Feijão',
          categoria: 'alimentos',
          quantidade: 10,
          unidade: 'pacotes',
          prioridade: 'alta',
        },
      })
    }
    const { id: novaOferta } = await prisma.oferta.create({
      data: {
        doadorId,
        produto: 'Feijão',
        categoria: 'alimentos',
        validade: new Date(`${dia(1)}T00:00:00Z`),
        modo: 'moto',
        itens: {
          create: {
            quantidade: 1,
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
    // A primeira proposta, recusada, faz a oferta ir para a outra instituição
    const primeira = (await conexoes.propor(novaOferta, new Date())) ?? ''
    await prisma.proposta.update({ where: { id: primeira }, data: { situacao: 'recusada' } })
    await prisma.oferta.update({ where: { id: novaOferta }, data: { situacao: 'disponivel' } })

    // Act
    const segunda = (await conexoes.propor(novaOferta, new Date())) ?? ''

    // Assert
    const notas = await prisma.proposta.findMany({
      where: { id: { in: [primeira, segunda] } },
      select: { equidade: true, necessidade: { select: { instituicaoId: true } } },
    })
    expect(new Set(notas.map((nota) => nota.necessidade.instituicaoId)).size).toBe(2)
    expect(notas[0]?.equidade).toBe(notas[1]?.equidade)
  })

  it('CA-17 · a cotação da proposta de outra instituição responde 404', async () => {
    // Arrange
    const c = await aceita()
    const outra = await aceita()

    // Act
    const resposta = await cotar(c, outra.cookie)

    // Assert
    expect(resposta.status).toBe(404)
  })

  it('CA-17 · o doador pedindo a cotação responde 403', async () => {
    // Arrange
    const c = await aceita()

    // Act
    const resposta = await cotar(c, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(403)
  })
})
