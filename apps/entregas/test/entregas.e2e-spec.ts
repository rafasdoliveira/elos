import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { Simulador } from '../src/modulos/entregas/simulador.js'

const REFERENCIA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const PEDIDO = {
  referencia: REFERENCIA,
  cotacao: '8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70',
  coleta: { endereco: 'Rua Exemplo das Flores, 120', cep: '60110-000', contato: '(85) 90000-0001' },
  entrega: { endereco: 'Av. Exemplo, 455', cep: '60115-150', contato: '(85) 90000-0002' },
  itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
}

// O provedor é a fronteira: o e2e confere o serviço com o banco real e o simulador falso
const simulador = {
  cotar: vi.fn(),
  pedir: vi.fn().mockResolvedValue({
    id: 'ENT-K7Q2',
    referencia: REFERENCIA,
    veiculo: 'moto',
    distanciaEmKm: 5.8,
    valorEmCentavos: 1308,
    situacao: 'recebido',
    historico: [{ situacao: 'recebido', em: '2026-12-10T12:00:00.000Z' }],
  }),
  consultar: vi.fn(),
}

let app: INestApplication<App>
let prisma: PrismaService

function comToken(teste: request.Test, token = process.env.ENTREGAS_TOKEN) {
  return teste.set('Authorization', `Bearer ${token}`)
}

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Simulador)
    .useValue(simulador)
    .compile()
  app = modulo.createNestApplication()
  await app.init()
  prisma = app.get(PrismaService)
})

beforeEach(async () => {
  await prisma.entrega.deleteMany()
  simulador.pedir.mockClear()
})

afterAll(async () => {
  await app.close()
})

describe('serviço de entregas (SPEC-019)', () => {
  it('sem o token de serviço, responde 401', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).post('/entregas').send(PEDIDO)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('com outro token, responde 401', async () => {
    // Act
    const resposta = await comToken(
      request(app.getHttpServer()).post('/entregas'),
      'x'.repeat(40),
    ).send(PEDIDO)

    // Assert
    expect(resposta.status).toBe(401)
  })

  it('o /saude responde sem token, para o healthcheck', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/saude')

    // Assert
    expect(resposta.status).toBe(200)
  })

  it('CA-6 · pede a entrega e a guarda, e o mesmo pedido de novo devolve a mesma', async () => {
    // Arrange
    await comToken(request(app.getHttpServer()).post('/entregas')).send(PEDIDO)

    // Act
    const resposta = await comToken(request(app.getHttpServer()).post('/entregas')).send(PEDIDO)

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toMatchObject({ codigo: 'ENT-K7Q2', situacao: 'recebido' })
    expect(simulador.pedir).toHaveBeenCalledOnce()
    expect(await prisma.entrega.count()).toBe(1)
  })

  it('CA-11 · pedido com nome ou CNPJ é recusado com 400', async () => {
    // Act
    const resposta = await comToken(request(app.getHttpServer()).post('/entregas')).send({
      ...PEDIDO,
      coleta: { ...PEDIDO.coleta, razaoSocial: 'Padaria Exemplo' },
    })

    // Assert
    expect(resposta.status).toBe(400)
    expect(simulador.pedir).not.toHaveBeenCalled()
  })
})
