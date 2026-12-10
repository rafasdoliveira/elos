import { createHmac, randomUUID } from 'node:crypto'

import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'
import type { MockInstance } from 'vitest'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { AcompanhamentoService } from '../src/modulos/entregas/acompanhamento.service.js'
import { Simulador } from '../src/modulos/entregas/simulador.js'

// O simulador e a api são a fronteira: o webhook chega pelo HTTP de verdade, o aviso à api sai
// por um fetch falso (SPEC-023)
const REFERENCIA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const SEGREDO = process.env.SIMULADOR_SEGREDO_DO_WEBHOOK ?? ''
const RECEBIDO_EM = new Date('2026-12-10T12:00:00.000Z')

let app: INestApplication<App>
let prisma: PrismaService
let aviso: MockInstance<typeof fetch>
const simulador = { cotar: vi.fn(), pedir: vi.fn(), consultar: vi.fn() }

function evento(dados: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    pedido: 'ENT-K7Q2',
    referencia: REFERENCIA,
    situacao: 'coletado',
    em: '2026-12-10T12:30:00.000Z',
    ...dados,
  }
}

function agora(): string {
  return String(Math.floor(Date.now() / 1000))
}

function assinatura(timestamp: string, corpo: string, segredo = SEGREDO): string {
  return `sha256=${createHmac('sha256', segredo).update(`${timestamp}.${corpo}`).digest('hex')}`
}

function enviar(dados: object, { timestamp = agora(), segredo = SEGREDO, assinada = true } = {}) {
  const corpo = JSON.stringify(dados)
  const chamada = request(app.getHttpServer())
    .post('/provedor/eventos')
    .set('Content-Type', 'application/json')
    .set('X-Timestamp', timestamp)
  return (
    assinada ? chamada.set('X-Assinatura', assinatura(timestamp, corpo, segredo)) : chamada
  ).send(corpo)
}

async function guardada() {
  return prisma.entrega.findUniqueOrThrow({ where: { referencia: REFERENCIA } })
}

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Simulador)
    .useValue(simulador)
    .compile()
  app = modulo.createNestApplication({ rawBody: true })
  await app.init()
  prisma = app.get(PrismaService)
})

beforeEach(async () => {
  await prisma.eventoRecebido.deleteMany()
  await prisma.entrega.deleteMany()
  await prisma.entrega.create({
    data: {
      referencia: REFERENCIA,
      codigo: 'ENT-K7Q2',
      veiculo: 'moto',
      valorEmCentavos: 1308,
      situacao: 'entregador-designado',
      situacaoEm: RECEBIDO_EM,
      avisada: 'entregador-designado',
    },
  })
  aviso = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }))
})

afterEach(() => vi.restoreAllMocks())

afterAll(async () => {
  await app.close()
})

describe('webhook do simulador (e2e, SPEC-023)', () => {
  it('CA-6 · o evento assinado e novo muda a entrega e avisa a api', async () => {
    // Act
    const resposta = await enviar(evento())

    // Assert
    expect(resposta.status).toBe(200)
    expect(await guardada()).toMatchObject({
      situacao: 'coletado',
      situacaoEm: new Date('2026-12-10T12:30:00.000Z'),
      avisada: 'coletado',
    })
    const [url, opcoes] = (aviso.mock.calls[0] ?? []) as [URL, { body: string }]
    expect(url.href).toBe('http://api.invalid/interno/entregas/eventos')
    expect(JSON.parse(opcoes.body)).toEqual({
      referencia: REFERENCIA,
      codigo: 'ENT-K7Q2',
      situacao: 'coletado',
      em: '2026-12-10T12:30:00.000Z',
    })
  })

  it('CA-7 · o mesmo id de novo responde 200 sem mudar nada nem avisar a api', async () => {
    // Arrange
    const repetido = evento()
    await enviar(repetido)
    await prisma.entrega.update({ where: { referencia: REFERENCIA }, data: { situacao: 'x' } })
    aviso.mockClear()

    // Act
    const resposta = await enviar(repetido)

    // Assert
    expect(resposta.status).toBe(200)
    expect((await guardada()).situacao).toBe('x')
    expect(aviso).not.toHaveBeenCalled()
  })

  it.each([
    ['sem assinatura', { assinada: false }],
    ['com outro segredo', { segredo: 'outro-segredo-que-nao-e-o-do-ambiente-x' }],
  ])('CA-8 · o evento %s responde 401 e nada muda', async (_caso, opcoes) => {
    // Act
    const resposta = await enviar(evento(), opcoes)

    // Assert
    expect(resposta.status).toBe(401)
    expect(resposta.body).toMatchObject({ mensagem: 'Assinatura inválida.' })
    expect((await guardada()).situacao).toBe('entregador-designado')
    expect(await prisma.eventoRecebido.count()).toBe(0)
  })

  it('CA-8 · o corpo mudado depois de assinado responde 401', async () => {
    // Arrange
    const timestamp = agora()
    const assinada = assinatura(timestamp, JSON.stringify(evento()))

    // Act
    const resposta = await request(app.getHttpServer())
      .post('/provedor/eventos')
      .set('Content-Type', 'application/json')
      .set('X-Timestamp', timestamp)
      .set('X-Assinatura', assinada)
      .send(JSON.stringify(evento({ situacao: 'entregue' })))

    // Assert
    expect(resposta.status).toBe(401)
    expect(resposta.body).toMatchObject({ mensagem: 'Assinatura inválida.' })
    expect(await prisma.eventoRecebido.count()).toBe(0)
  })

  it.each([
    ['de 6 minutos atrás', -6 * 60],
    ['de 6 minutos à frente', 6 * 60],
  ])('CA-9 · o evento %s responde 401 com "Evento fora do prazo."', async (_caso, segundos) => {
    // Arrange
    const timestamp = String(Math.floor(Date.now() / 1000) + segundos)

    // Act
    const resposta = await enviar(evento(), { timestamp })

    // Assert
    expect(resposta.status).toBe(401)
    expect(resposta.body).toMatchObject({ mensagem: 'Evento fora do prazo.' })
    expect((await guardada()).situacao).toBe('entregador-designado')
  })

  it('CA-10 · o corpo assinado fora do contrato responde 400 com "Evento inválido."', async () => {
    // Act
    const resposta = await enviar(evento({ endereco: 'Rua Exemplo, 120' }))

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toMatchObject({ mensagem: 'Evento inválido.' })
    expect(await prisma.eventoRecebido.count()).toBe(0)
  })

  it('CA-11 · o evento mais antigo que a situação gravada não muda a entrega', async () => {
    // Act
    const resposta = await enviar(evento({ em: '2026-12-10T11:59:00.000Z' }))

    // Assert
    expect(resposta.status).toBe(200)
    expect((await guardada()).situacao).toBe('entregador-designado')
    expect(await prisma.eventoRecebido.count()).toBe(1)
    expect(aviso).not.toHaveBeenCalled()
  })

  it('CA-11 · um coletado atrasado não desfaz o entregue', async () => {
    // Arrange
    await enviar(evento({ situacao: 'entregue', em: '2026-12-10T13:00:00.000Z' }))
    aviso.mockClear()

    // Act
    const resposta = await enviar(evento({ situacao: 'coletado', em: '2026-12-10T13:05:00.000Z' }))

    // Assert
    expect(resposta.status).toBe(200)
    expect((await guardada()).situacao).toBe('entregue')
    expect(aviso).not.toHaveBeenCalled()
  })

  it('CA-12 · o evento de uma referência desconhecida responde 200 sem efeito e guarda o id', async () => {
    // Arrange
    const desconhecido = evento({ referencia: randomUUID() })

    // Act
    const resposta = await enviar(desconhecido)

    // Assert
    expect(resposta.status).toBe(200)
    expect((await guardada()).situacao).toBe('entregador-designado')
    expect(aviso).not.toHaveBeenCalled()
    expect(await prisma.eventoRecebido.count({ where: { id: desconhecido.id } })).toBe(1)
  })

  it('CA-13 · a rota dos eventos aceita a assinatura sem o token de serviço', async () => {
    // Act
    const resposta = await enviar(evento())

    // Assert
    expect(resposta.status).toBe(200)
  })

  it('CA-13 · as demais rotas continuam pedindo o token de serviço', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).post('/cotacoes').send({})

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('CA-9 · o evento com X-Timestamp que não é número responde 401 com "Evento fora do prazo."', async () => {
    // Act
    const resposta = await enviar(evento(), { timestamp: 'agora' })

    // Assert
    expect(resposta.status).toBe(401)
    expect(resposta.body).toMatchObject({ mensagem: 'Evento fora do prazo.' })
  })

  it('CA-11 · a consulta que responde depois de um webhook mais novo não desfaz o entregue', async () => {
    // Arrange
    simulador.consultar.mockImplementationOnce(async () => {
      await enviar(evento({ situacao: 'entregue', em: '2026-12-10T13:00:00.000Z' }))
      return {
        id: 'ENT-K7Q2',
        referencia: REFERENCIA,
        veiculo: 'moto',
        distanciaEmKm: 5.8,
        valorEmCentavos: 1308,
        situacao: 'coletado',
        historico: [{ situacao: 'coletado', em: '2026-12-10T12:30:00.000Z' }],
      }
    })
    aviso.mockClear()

    // Act
    await app.get(AcompanhamentoService).acompanhar(new Date('2027-01-01T00:00:00.000Z'))

    // Assert
    expect(await guardada()).toMatchObject({ situacao: 'entregue', avisada: 'entregue' })
    const situacoesAvisadas = aviso.mock.calls.map(
      ([, opcoes]) =>
        (JSON.parse((opcoes as { body: string }).body) as { situacao: string }).situacao,
    )
    expect(situacoesAvisadas).toEqual(['entregue'])
  })

  it('CA-6 · com a api fora, o evento fica recebido e o aviso sai pela rodada seguinte', async () => {
    // Arrange
    aviso.mockResolvedValue(new Response(null, { status: 503 }))

    // Act
    const resposta = await enviar(evento())

    // Assert
    expect(resposta.status).toBe(200)
    expect(await guardada()).toMatchObject({
      situacao: 'coletado',
      avisada: 'entregador-designado',
    })
  })
})
