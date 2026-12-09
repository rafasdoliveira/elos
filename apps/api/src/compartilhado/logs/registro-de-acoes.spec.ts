import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { LoggerModule, PinoLogger } from 'nestjs-pino'

import { RegistroDeAcoes } from './registro-de-acoes.js'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'

// pino de verdade escrevendo em memória: prova a linha que sai, e não a chamada ao logger
async function aplicacaoQueGuardaOsLogs() {
  const linhas: Record<string, unknown>[] = []
  const destino = { write: (linha: string) => linhas.push(JSON.parse(linha)) }
  const modulo = await Test.createTestingModule({
    imports: [LoggerModule.forRoot({ pinoHttp: [{ level: 'info' }, destino] })],
    providers: [RegistroDeAcoes],
  }).compile()
  const app: INestApplication = modulo.createNestApplication({ logger: false })
  await app.init()
  return { app, linhas }
}

describe('RegistroDeAcoes', () => {
  let contexto: Awaited<ReturnType<typeof aplicacaoQueGuardaOsLogs>>

  beforeAll(async () => {
    contexto = await aplicacaoQueGuardaOsLogs()
  })

  afterAll(async () => {
    await contexto.app.close()
  })

  it('registra a ação com o trace id da requisição, o id opaco da conta e o perfil', async () => {
    // Arrange
    const registro = contexto.app.get(RegistroDeAcoes)
    const logger = await contexto.app.resolve(PinoLogger)

    // Act
    logger.runInContext(
      () => registro.registrar({ acao: 'oferta.criada', contaId: 'c_8f3a2b', perfil: 'empresa' }),
      { bindings: { traceId: TRACE_ID } },
    )

    // Assert
    expect(contexto.linhas).toContainEqual(
      expect.objectContaining({
        acao: 'oferta.criada',
        contaId: 'c_8f3a2b',
        perfil: 'empresa',
        traceId: TRACE_ID,
      }),
    )
  })

  it('CA-26 · registra a ação sem conta só com a ação e o trace id', async () => {
    // Arrange
    const registro = contexto.app.get(RegistroDeAcoes)
    const logger = await contexto.app.resolve(PinoLogger)

    // Act
    logger.runInContext(() => registro.registrarSemConta('sessao.recusada'), {
      bindings: { traceId: TRACE_ID },
    })

    // Assert
    const linha = contexto.linhas.find((l) => l.acao === 'sessao.recusada')
    expect(linha).toMatchObject({ acao: 'sessao.recusada', traceId: TRACE_ID })
    expect(linha).not.toHaveProperty('contaId')
  })

  it('CA-16 (SPEC-013) · leva o id opaco da proposta quando a ação é sobre uma conversa', async () => {
    // Arrange
    const registro = contexto.app.get(RegistroDeAcoes)

    // Act
    registro.registrar({
      acao: 'mensagem.enviada',
      contaId: 'c_8f3a2b',
      perfil: 'instituicao',
      propostaId: 'p_1d2e3f',
    })

    // Assert
    const linha = contexto.linhas.find((l) => l.acao === 'mensagem.enviada')
    expect(linha).toMatchObject({
      contaId: 'c_8f3a2b',
      perfil: 'instituicao',
      propostaId: 'p_1d2e3f',
    })
  })
})
