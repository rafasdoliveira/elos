import { getStorageToken, type ThrottlerStorageService } from '@nestjs/throttler'
import { randomUUID } from 'node:crypto'

import type { INestApplication } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import { SchedulerRegistry } from '@nestjs/schedule'
import { Test, type TestingModuleBuilder } from '@nestjs/testing'
import type { NovoPedidoDeEntrega, RespostaDoPedidoDeEntrega } from '@elos/contratos'
import { PARAMS_PROVIDER_TOKEN } from 'nestjs-pino'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { opcoesDoLogger } from '../src/compartilhado/logs/opcoes-do-logger.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'

export const COLETA = '60110-000'
export const ENTREGA = '60115-150'

export interface Ambiente {
  app: INestApplication<App>
  prisma: PrismaService
  // Linhas de log em JSON, na ordem em que saíram
  logs: string[]
}

export async function subir(
  ajustar: (modulo: TestingModuleBuilder) => TestingModuleBuilder = (modulo) => modulo,
): Promise<Ambiente> {
  const logs: string[] = []
  const config = { get: (chave: string) => (chave === 'NODE_ENV' ? 'test' : undefined) }
  const { pinoHttp } = opcoesDoLogger(config as unknown as ConfigService)
  const construtor = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PARAMS_PROVIDER_TOKEN)
    .useValue({
      pinoHttp: [{ ...pinoHttp, level: 'info' }, { write: (linha: string) => logs.push(linha) }],
    })
  const modulo = await ajustar(construtor).compile()
  const app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  // Os testes chamam as rodadas com o relógio que querem; a do relógio de verdade mandaria um
  // webhook no meio de um teste
  const agenda = app.get(SchedulerRegistry)
  for (const nome of agenda.getIntervals()) agenda.deleteInterval(nome)
  const prisma = app.get(PrismaService)
  return { app, prisma, logs }
}

// Cada teste começa sem pedidos e com a configuração da spec, sem falhas sorteadas
export async function limparBanco(prisma: PrismaService): Promise<void> {
  await prisma.sessaoDoOperador.deleteMany()
  await prisma.mudancaDeSituacao.deleteMany()
  await prisma.pedido.deleteMany()
  await prisma.cotacao.deleteMany()
  await prisma.configuracao.update({
    where: { id: 1 },
    data: {
      modoManual: false,
      minutosAteDesignar: 2,
      minutosAteColeta: 10,
      minutosAteEntrega: 30,
      falhaSemEntregador: 0,
      falhaCancelamento: 0,
    },
  })
}

export function chamar(app: INestApplication<App>) {
  const comChave = (teste: request.Test) =>
    teste.set('Authorization', `Bearer ${process.env.SIMULADOR_CHAVE_DE_API}`)
  return {
    get: (caminho: string) => comChave(request(app.getHttpServer()).get(caminho)),
    post: (caminho: string, corpo?: object) =>
      comChave(request(app.getHttpServer()).post(caminho)).send(corpo),
  }
}

export function corpoDaCotacao(dados: object = {}): object {
  return { veiculo: 'carro', coleta: { cep: COLETA }, entrega: { cep: ENTREGA }, ...dados }
}

export function corpoDoPedido(cotacao: string): NovoPedidoDeEntrega {
  return {
    cotacao,
    referencia: `ent_${randomUUID()}`,
    coleta: { endereco: 'Rua Exemplo das Flores, 120', cep: COLETA, contato: '(85) 90000-0001' },
    entrega: { endereco: 'Av. Exemplo, 455', cep: ENTREGA, contato: '(85) 90000-0002' },
    itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
  }
}

export async function cotar(app: INestApplication<App>): Promise<string> {
  const resposta = await chamar(app).post('/cotacoes', corpoDaCotacao())
  return (resposta.body as { id: string }).id
}

export async function pedir(app: INestApplication<App>): Promise<RespostaDoPedidoDeEntrega> {
  const resposta = await chamar(app).post('/pedidos', corpoDoPedido(await cotar(app)))
  return resposta.body as RespostaDoPedidoDeEntrega
}

export const SENHA_DO_OPERADOR = 'senha-so-dos-testes-e2e'

// O cookie da sessão do operador, pelo login de verdade (SPEC-024)
export async function entrar(app: INestApplication<App>): Promise<string> {
  const resposta = await request(app.getHttpServer())
    .post('/operador/sessao')
    .send({ usuario: 'operador', senha: SENHA_DO_OPERADOR })
  const cookies = resposta.get('Set-Cookie') ?? []
  return cookies.map((cookie) => cookie.split(';')[0]).join('; ')
}

// O throttler guarda as contagens em dois mapas; o fechamento zera os dois e a próxima contagem
// recomeça a varredura. Sem isso, os logins de todos os testes somam no limite do login (CA-3)
export function zerarLimiteDeEntrada(app: INestApplication<App>): void {
  app.get<ThrottlerStorageService>(getStorageToken()).onApplicationShutdown()
}

export function comoOperador(app: INestApplication<App>, cookie: string) {
  return {
    get: (caminho: string) => request(app.getHttpServer()).get(caminho).set('Cookie', cookie),
    post: (caminho: string) => request(app.getHttpServer()).post(caminho).set('Cookie', cookie),
    put: (caminho: string) => request(app.getHttpServer()).put(caminho).set('Cookie', cookie),
  }
}
