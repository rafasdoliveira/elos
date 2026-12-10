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
import { RegistroDeAcoes } from '../src/compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { ConexoesService } from '../src/modulos/conexoes/conexoes.service.js'
import { EsperaDaEntregaService } from '../src/modulos/conexoes/espera-da-entrega.service.js'
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'
import { RodadaDaEntrega } from '../src/modulos/conexoes/rodada-da-entrega.js'
import { TentativasDeEntregaService } from '../src/modulos/conexoes/tentativas-de-entrega.service.js'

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
let tentativas: TentativasDeEntregaService
let entregas: ServicoDeEntregas
let cotarNoServico: MockInstance<ServicoDeEntregas['cotar']>
let pedirAoServico: MockInstance<ServicoDeEntregas['pedir']>
let senhaHash: string
const email = new EmailFalso()
let espera: EsperaDaEntregaService
let registro: RegistroDeAcoes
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
    .useValue(email)
    // Sem o agendador: a rodada de verdade, no meio de um teste, mudaria o que ele confere
    .overrideProvider(RodadaDaConexao)
    .useValue({})
    .overrideProvider(RodadaDaEntrega)
    .useValue({})
    .compile()
  app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  prisma = app.get(PrismaService)
  conexoes = app.get(ConexoesService)
  tentativas = app.get(TentativasDeEntregaService)
  espera = app.get(EsperaDaEntregaService)
  registro = app.get(RegistroDeAcoes)
  entregas = app.get(ServicoDeEntregas)
})

beforeEach(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  vi.restoreAllMocks()
  email.limpar()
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

describe('Acompanhar a entrega (e2e, SPEC-025)', () => {
  const UM_MINUTO = 60 * 1000

  function evento(c: Cenario, situacao: string, em = new Date()) {
    return { referencia: c.propostaId, codigo: 'ENT-7K2M', situacao, em: em.toISOString() }
  }

  async function queFalhou(situacao = 'cancelado'): Promise<Cenario> {
    const c = await comEntrega()
    await avisar(evento(c, situacao))
    return c
  }

  // O próximo pedido ao serviço volta com outro código
  function proximoPedido(codigo = 'ENT-NVVA', valorEmCentavos = 1250) {
    pedirAoServico.mockImplementationOnce((corpo) =>
      Promise.resolve({
        referencia: corpo.referencia,
        codigo,
        veiculo: 'moto',
        valorEmCentavos,
        situacao: 'recebido',
      }),
    )
  }

  function daquiA(minutos: number): Date {
    return new Date(Date.now() + minutos * UM_MINUTO)
  }

  function gravada(c: Cenario) {
    return prisma.proposta.findUniqueOrThrow({ where: { id: c.propostaId } })
  }

  function trocar(c: Cenario, cookie = c.cookie) {
    return servidor().post(`/propostas/${c.propostaId}/entrega/retirada`).set('Cookie', cookie)
  }

  function situacoes(corpo: { entrega: { historico: { situacao: string }[] } }): string[] {
    return corpo.entrega.historico.map(({ situacao }) => situacao)
  }

  it('CA-1 · a proposta traz as situações em ordem, com a hora e nada do doador', async () => {
    // Arrange
    const c = await comEntrega()
    await avisar(evento(c, 'entregador-designado', daquiA(2)))
    await avisar(evento(c, 'coletado', daquiA(12)))

    // Act
    const resposta = await buscar(c)

    // Assert
    expect(situacoes(resposta.body)).toEqual(['recebido', 'entregador-designado', 'coletado'])
    expect(JSON.stringify(resposta.body)).not.toMatch(/PADARIA|RUA EXEMPLO|90000/)
  })

  it('CA-3 · o mesmo aviso de novo não repete a situação nem adia a tentativa', async () => {
    // Arrange
    const c = await queFalhou('sem-entregador')
    const antes = await gravada(c)

    // Act
    await avisar(evento(c, 'sem-entregador', daquiA(1)))

    // Assert
    const resposta = await buscar(c)
    expect(situacoes(resposta.body)).toEqual(['recebido', 'sem-entregador'])
    expect((await gravada(c)).proximaTentativaEm).toEqual(antes.proximaTentativaEm)
  })

  it('CA-4 · a entrega de antes, sem histórico, traz só a situação', async () => {
    // Arrange
    const c = await comEntrega()
    await prisma.situacaoDaEntrega.deleteMany({ where: { propostaId: c.propostaId } })

    // Act
    const resposta = await buscar(c)

    // Assert
    expect(resposta.body.entrega).toEqual({
      codigo: 'ENT-7K2M',
      situacao: 'recebido',
      valorEmCentavos: 1308,
    })
  })

  it('CA-5 · sem entregador, a próxima tentativa é 10 minutos depois do aviso', async () => {
    // Act
    const c = await queFalhou('sem-entregador')

    // Assert
    const { entrega } = (await buscar(c)).body
    const espera = Date.parse(entrega.falha.proximaTentativaEm) - Date.now()
    expect(espera).toBeGreaterThan(9 * UM_MINUTO)
    expect(espera).toBeLessThanOrEqual(10 * UM_MINUTO)
  })

  it('CA-5 · antes dos 10 minutos, a rodada não pede de novo', async () => {
    // Arrange
    await queFalhou('sem-entregador')

    // Act
    await tentativas.rodada(daquiA(9))

    // Assert
    expect(pedirAoServico).toHaveBeenCalledTimes(1)
  })

  it('CA-6 · cancelada, a próxima tentativa já vale na hora', async () => {
    // Act
    const c = await queFalhou('cancelado')

    // Assert
    const { entrega } = (await buscar(c)).body
    expect(Date.parse(entrega.falha.proximaTentativaEm)).toBeLessThanOrEqual(Date.now())
  })

  it('CA-7 · a rodada pede de novo com outra referência e os mesmos endereços e telefones', async () => {
    // Arrange
    const c = await queFalhou()

    // Act
    await tentativas.rodada(daquiA(1))

    // Assert
    const [primeiro, segundo] = pedirAoServico.mock.calls.map(([corpo]) => corpo)
    expect(segundo?.referencia).not.toBe(c.propostaId)
    expect({ ...segundo, referencia: '' }).toEqual({ ...primeiro, referencia: '' })
  })

  it('CA-8 · a proposta traz o código e o valor novos e o histórico dos dois pedidos', async () => {
    // Arrange
    const c = await queFalhou()
    proximoPedido()

    // Act
    await tentativas.rodada(daquiA(1))

    // Assert
    const { body } = await buscar(c)
    expect(body.entrega).toMatchObject({
      codigo: 'ENT-NVVA',
      situacao: 'recebido',
      valorEmCentavos: 1250,
    })
    expect(body.entrega).not.toHaveProperty('falha')
    expect(situacoes(body)).toEqual(['recebido', 'cancelado', 'recebido'])
  })

  it('CA-9 · a cotação mais cara traz o valor novo e o confirmado, sem pedir', async () => {
    // Arrange
    const c = await queFalhou()
    cotarNoServico.mockResolvedValueOnce({
      id: COTACAO,
      veiculo: 'moto',
      distanciaEmKm: 3.2,
      valorEmCentavos: 1400,
      prazoEmMinutos: 40,
      validaAte: new Date().toISOString(),
    })

    // Act
    await tentativas.rodada(daquiA(1))

    // Assert
    const { entrega } = (await buscar(c)).body
    expect(pedirAoServico).toHaveBeenCalledTimes(1)
    expect(entrega.falha.novaCotacao).toEqual({ valorEmCentavos: 1400, confirmadoEmCentavos: 1308 })
  })

  it('CA-10 · com a resposta do pedido perdida, o aviso dele é aceito como o pedido atual', async () => {
    // Arrange
    const c = await queFalhou()
    pedirAoServico.mockRejectedValueOnce(new EntregasIndisponivel())
    await tentativas.rodada(daquiA(1))
    const { referenciaEmEnvio } = await gravada(c)

    // Act
    await avisar({
      ...evento(c, 'entregador-designado'),
      referencia: referenciaEmEnvio,
      codigo: 'ENT-NVVA',
    })

    // Assert
    expect(await gravada(c)).toMatchObject({
      codigoDaEntrega: 'ENT-NVVA',
      situacaoDaEntrega: 'entregador-designado',
      referenciaDaEntrega: referenciaEmEnvio,
      referenciaEmEnvio: null,
    })
  })

  it('CA-11 · o aviso atrasado do pedido anterior não muda a situação', async () => {
    // Arrange
    const c = await queFalhou()
    proximoPedido()
    await tentativas.rodada(daquiA(1))

    // Act
    const resposta = await avisar(evento(c, 'coletado'))

    // Assert
    expect(resposta.status).toBe(204)
    expect((await gravada(c)).situacaoDaEntrega).toBe('recebido')
  })

  it('CA-12 · com a validade vencida, a rodada não tenta e a proposta diz que acabou', async () => {
    // Arrange
    const c = await queFalhou()
    await prisma.oferta.update({
      where: { id: c.ofertaId },
      data: { validade: new Date(`${dia(-1)}T00:00:00Z`) },
    })

    // Act
    await tentativas.rodada(daquiA(1))

    // Assert
    expect(pedirAoServico).toHaveBeenCalledTimes(1)
    expect((await buscar(c)).body.entrega.falha).toEqual({
      validadeVencida: true,
      podeTrocar: false,
    })
  })

  it('CA-12 · no dia da validade, a rodada ainda tenta', async () => {
    // Arrange
    const c = await queFalhou()
    await prisma.oferta.update({
      where: { id: c.ofertaId },
      data: { validade: new Date(`${dia(0)}T00:00:00Z`) },
    })

    // Act
    await tentativas.rodada(new Date())

    // Assert
    expect(pedirAoServico).toHaveBeenCalledTimes(2)
  })

  it('CA-13 · sem o telefone guardado, não há nova tentativa, só a troca', async () => {
    // Arrange
    const c = await comEntrega()
    await prisma.proposta.update({
      where: { id: c.propostaId },
      data: { telefoneDaEntrega: null },
    })
    await avisar(evento(c, 'cancelado'))

    // Act
    await tentativas.rodada(daquiA(20))

    // Assert
    expect(pedirAoServico).toHaveBeenCalledTimes(1)
    expect((await buscar(c)).body.entrega.falha).toEqual({
      validadeVencida: false,
      podeTrocar: true,
    })
  })

  it('CA-14 · a troca mostra o endereço e o código da retirada, e as tentativas param', async () => {
    // Arrange
    const c = await queFalhou()

    // Act
    const resposta = await trocar(c)

    // Assert
    expect(resposta.status).toBe(204)
    const { body } = await buscar(c)
    expect(body).toMatchObject({
      chegada: 'retirada',
      enderecoDeRetirada: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
    })
    expect(body.codigoDeRetirada).toMatch(/^[A-Z2-9]{6}$/)
    await tentativas.rodada(daquiA(20))
    expect(pedirAoServico).toHaveBeenCalledTimes(1)
  })

  it('CA-15 · a entrega em andamento não pode ser trocada', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const resposta = await trocar(c)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'A entrega não pode mais ser trocada. Atualize a página.',
    })
    expect((await gravada(c)).chegada).toBe('entrega')
  })

  it('CA-15 · com a validade vencida, a troca responde 409', async () => {
    // Arrange
    const c = await queFalhou()
    await prisma.oferta.update({
      where: { id: c.ofertaId },
      data: { validade: new Date(`${dia(-1)}T00:00:00Z`) },
    })

    // Act
    const resposta = await trocar(c)

    // Assert
    expect(resposta.status).toBe(409)
  })

  it('CA-15 · com um novo pedido em envio, a troca responde 409', async () => {
    // Arrange
    const c = await queFalhou()
    pedirAoServico.mockRejectedValueOnce(new EntregasIndisponivel())
    await tentativas.rodada(daquiA(1))

    // Act
    const resposta = await trocar(c)

    // Assert
    expect(resposta.status).toBe(409)
  })

  it('CA-16 · a troca da proposta de outra instituição responde 404', async () => {
    // Arrange
    const c = await queFalhou()
    const outra = await aceita()

    // Act
    const resposta = await trocar(c, outra.cookie)

    // Assert
    expect(resposta.status).toBe(404)
  })

  it('CA-16 · o doador trocando responde 403', async () => {
    // Arrange
    const c = await queFalhou()

    // Act
    const resposta = await trocar(c, c.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(403)
  })

  it('CA-16 · sem sessão, a troca responde 401', async () => {
    // Arrange
    const c = await queFalhou()

    // Act
    const resposta = await trocar(c, '')

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-17 · entregue, o telefone de quem recebe é apagado', async () => {
    // Arrange
    const c = await comEntrega()
    expect((await gravada(c)).telefoneDaEntrega).not.toBeNull()

    // Act
    await avisar(evento(c, 'entregue'))

    // Assert
    expect((await gravada(c)).telefoneDaEntrega).toBeNull()
  })

  it('CA-17 · trocada pela retirada, o telefone de quem recebe é apagado', async () => {
    // Arrange
    const c = await queFalhou()

    // Act
    await trocar(c)

    // Assert
    expect((await gravada(c)).telefoneDaEntrega).toBeNull()
  })

  describe('Decidir e encerrar a entrega que falha (SPEC-026)', () => {
    const UMA_HORA = 60 * UM_MINUTO

    function cotarPor(valorEmCentavos: number) {
      cotarNoServico.mockResolvedValueOnce({
        id: COTACAO,
        veiculo: 'moto',
        distanciaEmKm: 3.2,
        valorEmCentavos,
        prazoEmMinutos: 40,
        validaAte: new Date().toISOString(),
      })
    }

    // Cancelada, com a nova cotação acima dos R$ 13,08 confirmados
    async function maisCara(): Promise<Cenario> {
      const c = await queFalhou()
      await espera.rodada(new Date())
      cotarPor(1400)
      await tentativas.rodada(new Date())
      return c
    }

    async function comPedidoEmEnvio(): Promise<Cenario> {
      const c = await maisCara()
      await prisma.proposta.update({
        where: { id: c.propostaId },
        data: { referenciaEmEnvio: COTACAO },
      })
      return c
    }

    function validade(c: Cenario, deslocamento: number) {
      return prisma.oferta.update({
        where: { id: c.ofertaId },
        data: { validade: new Date(`${dia(deslocamento)}T00:00:00Z`) },
      })
    }

    async function venceOPrazo(c: Cenario): Promise<Cenario> {
      await espera.rodada(new Date())
      await espera.rodada(daquiA(121))
      return c
    }

    async function porPrazo(): Promise<Cenario> {
      return venceOPrazo(await queFalhou())
    }

    async function porValidade(): Promise<Cenario> {
      const c = await queFalhou()
      await validade(c, -1)
      await espera.rodada(new Date())
      return c
    }

    function confirmar(c: Cenario, valorEmCentavos = 1400, cookie = c.cookie) {
      return servidor()
        .post(`/propostas/${c.propostaId}/entrega/valor`)
        .set('Cookie', cookie)
        .send({ valorEmCentavos })
    }

    function desistir(c: Cenario, cookie = c.cookie) {
      return servidor().post(`/propostas/${c.propostaId}/desistencia`).set('Cookie', cookie)
    }

    function listar(c: Cenario) {
      return servidor().get('/propostas').set('Cookie', c.cookie)
    }

    function oferta(c: Cenario) {
      return prisma.oferta.findUniqueOrThrow({ where: { id: c.ofertaId } })
    }

    async function necessidadeDe(c: Cenario) {
      const { necessidade } = await prisma.proposta.findUniqueOrThrow({
        where: { id: c.propostaId },
        select: { necessidade: true },
      })
      return necessidade
    }

    it('CA-2 · o novo valor confirmado vira pedido na rodada seguinte', async () => {
      // Arrange
      const c = await maisCara()
      const resposta = await confirmar(c)
      cotarPor(1400)

      // Act
      await tentativas.rodada(daquiA(1))

      // Assert
      expect(resposta.status).toBe(204)
      expect(pedirAoServico).toHaveBeenCalledTimes(2)
      expect((await gravada(c)).valorConfirmadoEmCentavos).toBe(1400)
    })

    it('CA-3 · confirmar um valor que já mudou responde 409 e não muda nada', async () => {
      // Arrange
      const c = await maisCara()

      // Act
      const resposta = await confirmar(c, 1350)

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({
        mensagem: 'O valor da entrega mudou. Confira o novo valor.',
      })
      expect(await gravada(c)).toMatchObject({
        valorConfirmadoEmCentavos: 1308,
        novaCotacaoEmCentavos: 1400,
      })
    })

    it('CA-4 · cada valor confirmado fica gravado com a conta', async () => {
      // Arrange
      const c = await maisCara()

      // Act
      await confirmar(c)

      // Assert
      const { contaId } = await prisma.instituicao.findUniqueOrThrow({
        where: { id: (await necessidadeDe(c)).instituicaoId },
      })
      const valores = await prisma.valorConfirmado.findMany({
        where: { propostaId: c.propostaId },
        orderBy: { confirmadoEm: 'asc' },
        select: { valorEmCentavos: true, contaId: true },
      })
      expect(valores).toEqual([
        { valorEmCentavos: 1308, contaId },
        { valorEmCentavos: 1400, contaId },
      ])
    })

    it('CA-5 · a cotação que volta a caber no confirmado vira pedido sozinha', async () => {
      // Arrange
      const c = await maisCara()

      // Act
      await tentativas.rodada(daquiA(11))

      // Assert
      expect(pedirAoServico).toHaveBeenCalledTimes(2)
      expect((await listar(c)).body[0]).not.toHaveProperty('aguardaValor')
    })

    it('CA-6 · o e-mail traz os valores, o prazo e o link, sem nada do doador', async () => {
      // Act
      const c = await maisCara()

      // Assert
      const [mensagem] = email.enviados.filter((m) => m.assunto.includes('mais cara'))
      expect(mensagem?.assunto).toBe('A entrega da sua doação ficou mais cara')
      for (const trecho of ['Arroz', 'R$ 13,08', 'R$ 14,00', 'Decida até', c.propostaId]) {
        expect(mensagem?.texto).toContain(trecho)
      }
      expect(mensagem?.texto).not.toMatch(/PADARIA|RUA|90000|60110/)
    })

    it('CA-6 · a cotação seguinte não manda outro e-mail', async () => {
      // Arrange
      await maisCara()
      cotarPor(1450)

      // Act
      await tentativas.rodada(daquiA(11))

      // Assert
      expect(email.enviados.filter((m) => m.assunto.includes('mais cara'))).toHaveLength(1)
    })

    it('CA-7 · na lista, a proposta diz que aguarda o novo valor', async () => {
      // Arrange
      const c = await maisCara()

      // Act
      const resposta = await listar(c)

      // Assert
      expect(resposta.body[0]).toMatchObject({ id: c.propostaId, aguardaValor: true })
    })

    it('CA-7 · com o serviço de entregas fora depois disso, continua aguardando', async () => {
      // Arrange
      const c = await maisCara()
      cotarNoServico.mockRejectedValueOnce(new EntregasIndisponivel())

      // Act
      await tentativas.rodada(daquiA(11))

      // Assert
      expect((await listar(c)).body[0]).toMatchObject({ aguardaValor: true })
    })

    it('CA-8 · desistir devolve a oferta', async () => {
      // Arrange
      const c = await maisCara()

      // Act
      const resposta = await desistir(c)

      // Assert
      expect(resposta.status).toBe(204)
      expect(await gravada(c)).toMatchObject({
        situacao: 'devolvida',
        motivoDaDevolucao: 'desistencia',
        telefoneDaEntrega: null,
      })
      expect((await oferta(c)).situacao).toBe('disponivel')
    })

    // A cotação da rodada só responde depois do que a instituição faz na tela
    function duranteACotacao(valorEmCentavos: number, fazer: () => PromiseLike<unknown>) {
      cotarNoServico.mockImplementationOnce(async () => {
        await fazer()
        return {
          id: COTACAO,
          veiculo: 'moto',
          distanciaEmKm: 3.2,
          valorEmCentavos,
          prazoEmMinutos: 40,
          validaAte: new Date().toISOString(),
        }
      })
    }

    it('CA-8 · desistir durante a cotação não deixa sair um novo pedido', async () => {
      // Arrange
      const c = await maisCara()
      duranteACotacao(1308, () => desistir(c))

      // Act
      await tentativas.rodada(daquiA(11))

      // Assert
      expect(await gravada(c)).toMatchObject({ situacao: 'devolvida', referenciaEmEnvio: null })
      expect(pedirAoServico).toHaveBeenCalledTimes(1)
    })

    it('CA-2 · o valor confirmado durante a cotação não é pedido de novo', async () => {
      // Arrange
      const c = await maisCara()
      duranteACotacao(1400, () => confirmar(c))

      // Act
      await tentativas.rodada(daquiA(11))

      // Assert
      expect(await gravada(c)).toMatchObject({
        valorConfirmadoEmCentavos: 1400,
        novaCotacaoEmCentavos: null,
      })
    })

    it('CA-9 · sem um novo valor a decidir, desistir responde 409', async () => {
      // Arrange
      const c = await queFalhou()

      // Act
      const resposta = await desistir(c)

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({
        mensagem: 'Esta entrega não está aguardando a sua decisão. Atualize a página.',
      })
      expect((await gravada(c)).situacao).toBe('aceita')
    })

    it('CA-9 · sem um novo valor a decidir, confirmar responde 409', async () => {
      // Arrange
      const c = await queFalhou()

      // Act
      const resposta = await confirmar(c)

      // Assert
      expect(resposta.status).toBe(409)
    })

    it('CA-9 · com um novo pedido em envio, desistir responde 409', async () => {
      // Arrange
      const c = await comPedidoEmEnvio()

      // Act
      const resposta = await desistir(c)

      // Assert
      expect(resposta.status).toBe(409)
    })

    it('CA-9 · com um novo pedido em envio, confirmar responde 409', async () => {
      // Arrange
      const c = await comPedidoEmEnvio()

      // Act
      const resposta = await confirmar(c)

      // Assert
      expect(resposta.status).toBe(409)
    })

    it('CA-10 · a proposta traz até quando a entrega pode sair', async () => {
      // Arrange
      const c = await queFalhou()
      await espera.rodada(new Date())

      // Act
      const resposta = await buscar(c)

      // Assert
      const { falhouEm } = await gravada(c)
      expect(resposta.body.entrega.falha.esperaAte).toBe(
        new Date((falhouEm?.getTime() ?? 0) + 2 * UMA_HORA).toISOString(),
      )
    })

    it('CA-11 · a perecível não passa adiante antes de 2 horas', async () => {
      // Arrange
      const c = await queFalhou()
      await espera.rodada(new Date())

      // Act
      await espera.rodada(daquiA(119))

      // Assert
      expect((await gravada(c)).situacao).toBe('aceita')
    })

    it('CA-11 · a perecível passa adiante depois de 2 horas', async () => {
      // Act
      const c = await porPrazo()

      // Assert
      expect(await gravada(c)).toMatchObject({ situacao: 'devolvida', motivoDaDevolucao: 'prazo' })
    })

    it('CA-11 · a não perecível espera 24 horas', async () => {
      // Arrange
      const c = await queFalhou()
      await validade(c, 10)
      await espera.rodada(new Date())
      await espera.rodada(daquiA(23 * 60))
      const antes = await gravada(c)

      // Act
      await espera.rodada(daquiA(24 * 60 + 1))

      // Assert
      expect(antes.situacao).toBe('aceita')
      expect((await gravada(c)).situacao).toBe('devolvida')
    })

    it('CA-12 · a segunda falha não reinicia o prazo', async () => {
      // Arrange
      const c = await queFalhou()
      await espera.rodada(new Date())
      const { esperaAte, falhouEm } = await gravada(c)
      await tentativas.rodada(daquiA(1))
      const { referenciaDaEntrega } = await gravada(c)
      await avisar({ ...evento(c, 'cancelado'), referencia: referenciaDaEntrega })

      // Act
      await espera.rodada(daquiA(60))

      // Assert
      expect(await gravada(c)).toMatchObject({
        situacaoDaEntrega: 'cancelado',
        esperaAte,
        falhouEm,
      })
    })

    it('CA-12 · com um pedido em andamento, o prazo vencido não passa adiante', async () => {
      // Arrange
      const c = await queFalhou()
      await espera.rodada(new Date())
      await tentativas.rodada(daquiA(1))

      // Act
      await espera.rodada(daquiA(180))

      // Assert
      expect((await gravada(c)).situacao).toBe('aceita')
    })

    it('CA-13 · com a validade vencida, a proposta é devolvida e a oferta expira', async () => {
      // Act
      const c = await porValidade()

      // Assert
      expect(await gravada(c)).toMatchObject({
        situacao: 'devolvida',
        motivoDaDevolucao: 'validade',
      })
      expect((await oferta(c)).situacao).toBe('expirada')
    })

    it('CA-14 · o aceito sai do atendido, e a necessidade volta a aberta', async () => {
      // Act
      const c = await porPrazo()

      // Assert
      expect(await necessidadeDe(c)).toMatchObject({ situacao: 'aberta', atendido: 0 })
    })

    it('CA-14 · a necessidade encerrada continua encerrada', async () => {
      // Arrange
      const c = await queFalhou()
      await prisma.necessidade.update({
        where: { id: (await necessidadeDe(c)).id },
        data: { situacao: 'encerrada' },
      })

      // Act
      await venceOPrazo(c)

      // Assert
      expect(await necessidadeDe(c)).toMatchObject({ situacao: 'encerrada', atendido: 0 })
    })

    it('CA-14 · sem a quantidade gravada (aceite antigo), a necessidade não muda', async () => {
      // Arrange
      const c = await queFalhou()
      await prisma.proposta.update({
        where: { id: c.propostaId },
        data: { quantidadeAceita: null },
      })

      // Act
      await venceOPrazo(c)

      // Assert
      expect(await necessidadeDe(c)).toMatchObject({ situacao: 'atendida', atendido: 60 })
    })

    // A oferta e a necessidade de outra instituição, livres para uma nova rodada
    async function outraLivre(): Promise<Cenario> {
      const outra = await proposta()
      await prisma.proposta.update({
        where: { id: outra.propostaId },
        data: { situacao: 'recusada' },
      })
      await prisma.oferta.update({
        where: { id: outra.ofertaId },
        data: { situacao: 'disponivel' },
      })
      await prisma.necessidade.update({
        where: { id: (await necessidadeDe(outra)).id },
        data: { situacao: 'aberta' },
      })
      return outra
    }

    it('CA-15 · a oferta devolvida vai para outra instituição', async () => {
      // Arrange
      const c = await queFalhou()
      const outra = await outraLivre()
      await venceOPrazo(c)

      // Act
      const nova = (await conexoes.propor(c.ofertaId, new Date())) ?? ''

      // Assert
      const { necessidadeId } = await prisma.proposta.findUniqueOrThrow({ where: { id: nova } })
      expect(necessidadeId).toBe((await necessidadeDe(outra)).id)
    })

    it('CA-15 · quem devolveu concorre como se não tivesse aceitado', async () => {
      // Arrange
      const c = await queFalhou()
      const outra = await outraLivre()
      await venceOPrazo(c)

      // Act
      const nova = (await conexoes.propor(outra.ofertaId, new Date())) ?? ''

      // Assert
      expect(await prisma.proposta.findUniqueOrThrow({ where: { id: nova } })).toMatchObject({
        necessidadeId: (await necessidadeDe(c)).id,
        aceitasEm30Dias: 0,
        diasSemDoacao: null,
      })
    })

    it('CA-16 · com um pedido sem resposta, o prazo vencido espera', async () => {
      // Arrange
      const c = await comPedidoEmEnvio()

      // Act
      await espera.rodada(daquiA(180))

      // Assert
      expect((await gravada(c)).situacao).toBe('aceita')
    })

    it('CA-16 · com um pedido sem resposta, a validade vencida passa adiante', async () => {
      // Arrange
      const c = await comPedidoEmEnvio()
      await validade(c, -1)

      // Act
      await espera.rodada(new Date())

      // Assert
      expect((await gravada(c)).situacao).toBe('devolvida')
    })

    it('CA-17 · o aviso que chega depois da devolução não muda nada', async () => {
      // Arrange
      const c = await porPrazo()

      // Act
      const resposta = await avisar(evento(c, 'entregue'))

      // Assert
      expect(resposta.status).toBe(204)
      expect(await gravada(c)).toMatchObject({ situacao: 'devolvida', entregueEm: null })
      expect((await oferta(c)).situacao).toBe('disponivel')
    })

    it('CA-18 · a entrega que já estava em falha conta o prazo da primeira rodada', async () => {
      // Arrange
      const c = await queFalhou()
      await prisma.proposta.update({ where: { id: c.propostaId }, data: { falhouEm: null } })
      const agora = daquiA(300)

      // Act
      await espera.rodada(agora)

      // Assert
      expect(await gravada(c)).toMatchObject({
        situacao: 'aceita',
        esperaAte: new Date(agora.getTime() + 2 * UMA_HORA),
      })
    })

    it('CA-19 · por prazo, o e-mail diz que passou para outra instituição', async () => {
      // Act
      await porPrazo()

      // Assert
      const texto = email.enviados.at(-1)?.texto
      expect(texto).toContain(
        'A entrega não saiu a tempo, e a doação passou para outra instituição. Isso não reduz a sua pontuação.',
      )
      expect(texto).not.toMatch(/PADARIA|RUA|90000|60110/)
    })

    it('CA-19 · por validade, o e-mail diz que ela terminou', async () => {
      // Act
      await porValidade()

      // Assert
      expect(email.enviados.at(-1)?.texto).toContain(
        'A validade da doação terminou antes da entrega. Isso não reduz a sua pontuação.',
      )
    })

    // O doador recebe o aviso da SPEC-028 (CA-16); a instituição, que desistiu, não recebe nada
    it('CA-19 · por desistência, não há e-mail à instituição', async () => {
      // Arrange
      const c = await maisCara()
      email.limpar()

      // Act
      await desistir(c)

      // Assert
      expect(email.enviados.map(({ para, assunto }) => [para.split(/\d/)[0], assunto])).toEqual([
        ['empresa', 'O entregador não vem mais buscar a sua doação'],
      ])
    })

    it('CA-20 · a devolvida traz o motivo, sem código, entrega nem endereço', async () => {
      // Arrange
      const c = await porPrazo()

      // Act
      const { body } = await buscar(c)

      // Assert
      expect(body).toMatchObject({ situacao: 'devolvida', motivoDaDevolucao: 'prazo' })
      for (const campo of ['entrega', 'chegada', 'codigoDeRetirada', 'enderecoDeRetirada']) {
        expect(body).not.toHaveProperty(campo)
      }
    })

    it('CA-21 · entregue, a proposta traz a quantidade, e a necessidade a conta uma vez', async () => {
      // Arrange
      const c = await comEntrega()

      // Act
      await avisar(evento(c, 'entregue'))

      // Assert
      expect((await buscar(c)).body.quantidadeAceita).toBe(60)
      expect((await necessidadeDe(c)).atendido).toBe(60)
    })

    it.each([
      ['confirmar o valor', confirmar_],
      ['desistir', desistir],
    ])('CA-22 · %s da proposta de outra instituição responde 404', async (_nome, chamar) => {
      // Arrange
      const c = await maisCara()
      const outra = await aceita()

      // Act
      const resposta = await chamar(c, outra.cookie)

      // Assert
      expect(resposta.status).toBe(404)
    })

    it.each([
      ['confirmar o valor', confirmar_],
      ['desistir', desistir],
    ])('CA-22 · o doador que tenta %s recebe 403', async (_nome, chamar) => {
      // Arrange
      const c = await maisCara()

      // Act
      const resposta = await chamar(c, c.cookieDoDoador)

      // Assert
      expect(resposta.status).toBe(403)
    })

    it.each([
      ['confirmar o valor', confirmar_],
      ['desistir', desistir],
    ])('CA-22 · %s sem sessão responde 401', async (_nome, chamar) => {
      // Arrange
      const c = await maisCara()

      // Act
      const resposta = await chamar(c, '')

      // Assert
      expect(resposta.status).toBe(401)
    })

    function confirmar_(c: Cenario, cookie: string) {
      return confirmar(c, 1400, cookie)
    }

    it('CA-23 · com o e-mail fora, a doação passa adiante do mesmo jeito', async () => {
      // Arrange
      const c = await queFalhou()
      vi.spyOn(email, 'enviar').mockRejectedValue(new Error('fora do ar'))

      // Act
      await venceOPrazo(c)

      // Assert
      expect((await gravada(c)).situacao).toBe('devolvida')
    })

    it('CA-24 · a confirmação do valor vai ao log com a ação e a proposta', async () => {
      // Arrange
      const c = await maisCara()
      const registrar = vi.spyOn(registro, 'registrar')

      // Act
      await confirmar(c)

      // Assert
      expect(registrar.mock.calls).toEqual([
        [
          {
            acao: 'proposta.valor_confirmado',
            contaId: expect.any(String),
            perfil: 'instituicao',
            propostaId: c.propostaId,
          },
        ],
      ])
    })

    it('CA-24 · a desistência vai ao log com a ação e a proposta', async () => {
      // Arrange
      const c = await maisCara()
      const registrar = vi.spyOn(registro, 'registrar')

      // Act
      await desistir(c)

      // Assert
      expect(registrar.mock.calls).toEqual([
        [
          {
            acao: 'proposta.desistencia',
            contaId: expect.any(String),
            perfil: 'instituicao',
            propostaId: c.propostaId,
          },
        ],
      ])
    })

    it('CA-24 · a devolução da rodada vai ao log sem nenhum id', async () => {
      // Arrange
      const c = await queFalhou()
      const registrar = vi.spyOn(registro, 'registrarSemConta')

      // Act
      await venceOPrazo(c)

      // Assert
      expect(registrar.mock.calls).toEqual([['proposta.devolvida']])
    })
  })
})

describe('Acompanhar a coleta da entrega (e2e, SPEC-028)', () => {
  const PREVISTA = '2026-12-10T13:10:00.000Z'

  function evento(c: Cenario, situacao: string, extra: object = {}) {
    return {
      referencia: c.propostaId,
      codigo: 'ENT-7K2M',
      situacao,
      em: new Date().toISOString(),
      ...extra,
    }
  }

  function daOferta(c: Cenario, cookie = c.cookieDoDoador) {
    return servidor().get(`/ofertas/${c.ofertaId}/entrega`).set('Cookie', cookie)
  }

  function chegadas(cookie: string) {
    return servidor().get('/ofertas/chegadas').set('Cookie', cookie)
  }

  it('CA-7 · o doador vê o código e a previsão da coleta avisada pelo serviço de entregas', async () => {
    // Arrange
    const c = await comEntrega()
    await avisar(evento(c, 'entregador-designado', { coletaPrevistaEm: PREVISTA }))

    // Act
    const resposta = await daOferta(c)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toMatchObject({
      codigo: 'ENT-7K2M',
      situacao: 'entregador-designado',
      coletaPrevistaEm: PREVISTA,
    })
  })

  it('CA-4 · a lista do doador traz a linha da entrega com o código e a situação', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const resposta = await chegadas(c.cookieDoDoador)

    // Assert
    expect(resposta.body).toEqual([
      {
        oferta: c.ofertaId,
        produto: 'Arroz',
        forma: 'entrega',
        codigo: 'ENT-7K2M',
        situacao: 'recebido',
      },
    ])
  })

  it('CA-22 · a lista e a entrega não trazem nada da instituição nem o valor', async () => {
    // Arrange
    const c = await comEntrega()
    await avisar(evento(c, 'entregador-designado', { coletaPrevistaEm: PREVISTA }))

    // Act
    const [lista, entrega] = await Promise.all([chegadas(c.cookieDoDoador), daOferta(c)])

    // Assert
    const corpos = JSON.stringify([lista.body, entrega.body])
    expect(corpos).not.toMatch(/ASSOCIACAO|Joana|RUA EXEMPLO, 200|60110-100|90000-0002|1308/)
    expect(corpos).not.toMatch(/necessidade|instituicao/i)
  })

  it('CA-20 · o aviso atrasado do pedido anterior não muda a previsão do pedido atual', async () => {
    // Arrange
    const c = await comEntrega()
    await avisar(evento(c, 'cancelado'))
    pedirAoServico.mockImplementationOnce((corpo) =>
      Promise.resolve({
        referencia: corpo.referencia,
        codigo: 'ENT-NVVA',
        veiculo: 'moto',
        valorEmCentavos: 1308,
        situacao: 'recebido',
      }),
    )
    await tentativas.rodada(new Date(Date.now() + 60 * 1000))

    // Act
    await avisar(evento(c, 'entregador-designado', { coletaPrevistaEm: PREVISTA }))

    // Assert
    const { body } = await daOferta(c)
    expect(body).toMatchObject({ codigo: 'ENT-NVVA', situacao: 'recebido' })
    expect(body).not.toHaveProperty('coletaPrevistaEm')
  })

  it('CA-16 · o cancelamento pelo entregador manda o e-mail ao doador', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    await avisar(evento(c, 'cancelado'))

    // Assert
    const enviado = email.enviados.find(
      ({ assunto }) => assunto === 'O entregador não vem mais buscar a sua doação',
    )
    expect(enviado?.para).toMatch(/^empresa/)
    expect(enviado?.texto).toContain(`/doador/ofertas/${c.ofertaId}/entrega`)
  })

  it('CA-19 · a entrega da oferta de outro doador responde 404', async () => {
    // Arrange
    const c = await comEntrega()
    const outro = await comEntrega()

    // Act
    const resposta = await daOferta(c, outro.cookieDoDoador)

    // Assert
    expect(resposta.status).toBe(404)
  })

  it('CA-19 · a oferta sem entrega responde 404', async () => {
    // Arrange
    const c = await aceita()
    await escolherRetirada(c)

    // Act
    const resposta = await daOferta(c)

    // Assert
    expect(resposta.status).toBe(404)
  })

  it('CA-19 · a instituição pedindo a entrega e a lista responde 403', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const respostas = await Promise.all([daOferta(c, c.cookie), chegadas(c.cookie)])

    // Assert
    expect(respostas.map(({ status }) => status)).toEqual([403, 403])
  })

  it('CA-19 · sem sessão, a entrega e a lista respondem 401', async () => {
    // Arrange
    const c = await comEntrega()

    // Act
    const respostas = await Promise.all([daOferta(c, ''), chegadas('')])

    // Assert
    expect(respostas.map(({ status }) => status)).toEqual([401, 401])
  })
})
