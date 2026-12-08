import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'

// Precisa do PostgreSQL no ar (pnpm banco) e do DATABASE_URL no .env ou no ambiente
describe('GET /saude (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = modulo.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('responde 200 com a api e o banco no ar', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/saude')

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.body).toEqual({ situacao: 'ok', banco: 'ok', versao: expect.any(String) })
  })
})
