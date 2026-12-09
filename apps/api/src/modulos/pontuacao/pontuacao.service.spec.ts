import { ConflictException } from '@nestjs/common'
import { VALORES_INICIAIS_DA_PONTUACAO } from '@elos/contratos'

import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { PontuacaoService } from './pontuacao.service.js'

const ADMIN = '0f1e2d3c-4b5a-4968-8776-655443322110'
const SESSAO: Sessao = { contaId: ADMIN, perfil: 'admin' }
const V1 = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const V2 = '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const NOVOS = {
  pesos: { prioridade: 40, urgencia: 20, proximidade: 20, equidade: 20 },
  prazoPereciveisHoras: 2,
  prazoDemaisHoras: 24,
  digitosDoCep: 2,
}

function versao(id: string, valores: typeof NOVOS, criadaEm: string, email = 'admin@exemplo.org') {
  return {
    id,
    pesoPrioridade: valores.pesos.prioridade,
    pesoUrgencia: valores.pesos.urgencia,
    pesoProximidade: valores.pesos.proximidade,
    pesoEquidade: valores.pesos.equidade,
    prazoPereciveisHoras: valores.prazoPereciveisHoras,
    prazoDemaisHoras: valores.prazoDemaisHoras,
    digitosDoCep: valores.digitosDoCep,
    criadaEm: new Date(criadaEm),
    alteradaPor: { email },
  }
}

function montar(versoes: ReturnType<typeof versao>[] = []) {
  const ultima = versoes.at(-1) ?? null
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    configuracaoDaPontuacao: {
      findFirst: vi.fn().mockResolvedValue(ultima),
      create: vi.fn().mockResolvedValue(versao(V2, NOVOS, '2026-12-09T18:05:00.000Z')),
    },
  }
  const prisma = {
    $transaction: vi.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    configuracaoDaPontuacao: {
      findFirst: vi.fn().mockResolvedValue(ultima),
      findMany: vi.fn().mockResolvedValue(versoes),
    },
  }
  const registro = { registrar: vi.fn() }
  const service = new PontuacaoService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
  )
  return { service, registro, tx }
}

describe('PontuacaoService', () => {
  it('CA-1 · sem nenhuma versão, valem os valores iniciais, sem versão', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const atual = await service.atual()

    // Assert
    expect(atual).toEqual({ ...VALORES_INICIAIS_DA_PONTUACAO, versao: null })
  })

  it('CA-7 · salvar a partir de uma versão que já não é a atual responde 409 e não grava', async () => {
    // Arrange
    const { service, tx } = montar([
      versao(V1, { ...NOVOS, digitosDoCep: 3 }, '2026-12-09T17:00:00.000Z'),
    ])

    // Act
    const tentativa = service.salvar({ ...NOVOS, versao: null }, SESSAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
    expect(tx.configuracaoDaPontuacao.create).not.toHaveBeenCalled()
  })

  it('CA-2 · grava a versão nova com o admin que salvou', async () => {
    // Arrange
    const { service, tx } = montar()

    // Act
    const salva = await service.salvar({ ...NOVOS, versao: null }, SESSAO)

    // Assert
    expect(tx.configuracaoDaPontuacao.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ pesoPrioridade: 40, alteradaPorId: ADMIN }) as object,
    })
    expect(salva).toEqual({ ...NOVOS, versao: V2 })
  })

  it('CA-13 · registra pontuacao.alterada com a conta do admin, sem os valores', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.salvar({ ...NOVOS, versao: null }, SESSAO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'pontuacao.alterada',
      contaId: ADMIN,
      perfil: 'admin',
    })
  })

  it('salvar os mesmos valores não grava uma versão nova', async () => {
    // Arrange
    const { service, tx, registro } = montar()

    // Act
    await service.salvar({ ...VALORES_INICIAIS_DA_PONTUACAO, versao: null }, SESSAO)

    // Assert
    expect(tx.configuracaoDaPontuacao.create).not.toHaveBeenCalled()
    expect(registro.registrar).not.toHaveBeenCalled()
  })

  it('CA-11 · o histórico vem da mais recente à mais antiga, só com os campos mudados', async () => {
    // Arrange
    const { service } = montar([
      versao(V1, NOVOS, '2026-12-09T17:00:00.000Z', 'primeira@exemplo.org'),
      versao(V2, { ...NOVOS, digitosDoCep: 3 }, '2026-12-09T18:05:00.000Z', 'segunda@exemplo.org'),
    ])

    // Act
    const historico = await service.historico()

    // Assert
    expect(historico).toEqual([
      {
        id: V2,
        em: '2026-12-09T18:05:00.000Z',
        email: 'segunda@exemplo.org',
        campos: [{ campo: 'digitosDoCep', de: 2, para: 3 }],
      },
      {
        id: V1,
        em: '2026-12-09T17:00:00.000Z',
        email: 'primeira@exemplo.org',
        campos: [
          { campo: 'prioridade', de: 30, para: 40 },
          { campo: 'urgencia', de: 25, para: 20 },
          { campo: 'equidade', de: 25, para: 20 },
        ],
      },
    ])
  })

  it('CA-12 · sem nenhuma versão, o histórico é vazio', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const historico = await service.historico()

    // Assert
    expect(historico).toEqual([])
  })
})
