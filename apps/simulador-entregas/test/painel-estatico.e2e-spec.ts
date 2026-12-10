import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import request from 'supertest'

import { AppModule } from '../src/app.module.js'
import { servirPainel } from '../src/compartilhado/painel/servir-painel.js'

// Em arquivo à parte: sobe a aplicação com o painel de um build de mentira (SPEC-024, ADR-022)
describe('painel servido pelo simulador (e2e, SPEC-024)', () => {
  let app: NestExpressApplication

  beforeAll(async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'painel-'))
    mkdirSync(join(pasta, 'assets'))
    writeFileSync(join(pasta, 'index.html'), '<title>Entregas Simuladas</title>')
    writeFileSync(join(pasta, 'assets', 'app.js'), 'console.info("painel")')
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = modulo.createNestApplication<NestExpressApplication>()
    servirPainel(app, pasta)
    await app.init()
  })

  afterAll(() => app.close())

  it('CA-1 · a raiz leva ao painel', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/')

    // Assert
    expect(resposta.status).toBe(302)
    expect(resposta.headers.location).toBe('/painel/')
  })

  it.each(['/painel/', '/painel/entrar', '/painel/pedidos/ENT-K7Q2'])(
    'CA-1 · %s entrega a página do painel, sem a chave de API',
    async (caminho) => {
      // Act
      const resposta = await request(app.getHttpServer()).get(caminho)

      // Assert
      expect(resposta.status).toBe(200)
      expect(resposta.text).toContain('Entregas Simuladas')
    },
  )

  it('CA-1 · os arquivos do build saem como estão', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/painel/assets/app.js')

    // Assert
    expect(resposta.status).toBe(200)
    expect(resposta.text).toContain('painel')
  })

  it('um arquivo do build que não existe responde 404, sem a página', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/painel/assets/sumiu.js')

    // Assert
    expect(resposta.status).toBe(404)
  })

  it('CA-4 · a API do provedor continua pedindo a chave de API', async () => {
    // Act
    const resposta = await request(app.getHttpServer()).get('/pedidos/ENT-K7Q2')

    // Assert
    expect(resposta.status).toBe(401)
  })
})
