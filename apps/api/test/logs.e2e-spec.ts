import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'

const FORMATO_DO_TRACE_ID = /^[0-9a-f]{32}$/

// Precisa do PostgreSQL no ar (pnpm banco) e do DATABASE_URL no .env ou no ambiente
describe('trace id e respostas de erro (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = modulo.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('devolve um trace id novo no header quando a requisição não traz nenhum', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/saude')

    // Assert
    expect(resposta.headers['x-trace-id']).toMatch(FORMATO_DO_TRACE_ID)
  })

  it('mantém o trace id válido que veio da borda', async () => {
    // Act
    const resposta = await request(app.getHttpServer())
      .get('/saude')
      .set('X-Trace-Id', '4bf92f3577b34da6a3ce929d0e0e4736')

    // Assert
    expect(resposta.headers['x-trace-id']).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
  })

  it('troca o trace id fora do formato', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/saude').set('X-Trace-Id', 'abc')

    // Assert
    expect(resposta.headers['x-trace-id']).toMatch(FORMATO_DO_TRACE_ID)
  })

  it('responde a rota inexistente com mensagem em português e o mesmo trace id do header', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/rota-que-nao-existe')

    // Assert
    expect(resposta.status).toBe(404)
    expect(resposta.body).toEqual({
      status: 404,
      mensagem: 'Não encontrado.',
      traceId: resposta.headers['x-trace-id'],
    })
  })

  it('responde o JSON inválido sem devolver o trecho do corpo enviado', async () => {
    // Act
    const resposta = await request(app.getHttpServer())
      .post('/saude')
      .set('Content-Type', 'application/json')
      .send('{"senha": abc')

    // Assert
    expect(resposta.status).toBe(400)
    expect(resposta.body).toEqual({
      status: 400,
      mensagem: 'Dados inválidos.',
      traceId: resposta.headers['x-trace-id'],
    })
  })
})
