import { ConflictException, NotFoundException } from '@nestjs/common'

import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { DenunciasService } from './denuncias.service.js'

const ADMIN: Sessao = { contaId: '0f1e2d3c-4b5a-4968-8776-655443322110', perfil: 'admin' }
const DENUNCIA = 'b1704d3c-6f8e-4a2b-9ca3-5e6f708192a3'
const PROPOSTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const DENUNCIADA = '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081'
const RESPOSTA = 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192'

function gravada(texto = 'Sou da padaria do centro', encerrada = false) {
  return {
    id: DENUNCIA,
    criadaEm: new Date('2026-12-09T18:05:00Z'),
    motivo: 'identificacao',
    comentario: null,
    resultado: encerrada ? 'procedente' : null,
    observacao: encerrada ? 'Disse o nome.' : null,
    encerradaEm: encerrada ? new Date('2026-12-09T19:00:00Z') : null,
    encerradaPor: encerrada ? { email: 'admin@exemplo.org' } : null,
    mensagem: { id: DENUNCIADA, autor: 'doador', texto, propostaId: PROPOSTA },
  }
}

function montar(denuncia: ReturnType<typeof gravada> | null = gravada()) {
  const prisma = {
    denuncia: {
      findMany: vi.fn().mockResolvedValue(denuncia ? [denuncia] : []),
      findUnique: vi.fn().mockResolvedValue(denuncia),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    mensagem: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: DENUNCIADA,
          autor: 'doador',
          texto: 'Sou da padaria do centro',
          enviadaEm: new Date('2026-12-09T18:00:00Z'),
          denuncia: { resultado: 'procedente' },
        },
        {
          id: RESPOSTA,
          autor: 'instituicao',
          texto: 'Pode ser às 15h',
          enviadaEm: new Date('2026-12-09T18:01:00Z'),
          // Denunciada pelo outro lado, em outra denúncia
          denuncia: { resultado: null },
        },
      ]),
    },
  }
  const registro = { registrar: vi.fn() }
  const service = new DenunciasService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
  )
  return { service, prisma, registro }
}

describe('DenunciasService (SPEC-022)', () => {
  it('CA-6 · a lista traz o outro lado como denunciante, o código da conexão e o trecho', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const [denuncia] = await service.listar('aberta')

    // Assert
    expect(denuncia).toEqual({
      id: DENUNCIA,
      criadaEm: '2026-12-09T18:05:00.000Z',
      motivo: 'identificacao',
      denunciante: 'instituicao',
      trecho: 'Sou da padaria do centro',
      conexao: '7D3C1F9E',
      encerramento: null,
    })
  })

  it('CA-6 · o trecho corta em 120 caracteres, com "…"', async () => {
    // Arrange
    const { service } = montar(gravada('a'.repeat(130)))

    // Act
    const [denuncia] = await service.listar('aberta')

    // Assert
    expect(denuncia?.trecho).toBe(`${'a'.repeat(120)}…`)
  })

  it('CA-9 · a encerrada traz o resultado, a observação, o e-mail do admin e o momento', async () => {
    // Arrange
    const { service } = montar(gravada(undefined, true))

    // Act
    const [denuncia] = await service.listar('encerrada')

    // Assert
    expect(denuncia?.encerramento).toEqual({
      resultado: 'procedente',
      observacao: 'Disse o nome.',
      email: 'admin@exemplo.org',
      em: '2026-12-09T19:00:00.000Z',
    })
  })

  it('CA-8 · o detalhe traz a conversa inteira, com a denunciada marcada e o texto original', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const detalhe = await service.detalhe(DENUNCIA)

    // Assert
    expect(detalhe.comentario).toBeNull()
    expect(detalhe.conversa).toEqual([
      {
        id: DENUNCIADA,
        autor: 'doador',
        texto: 'Sou da padaria do centro',
        enviadaEm: '2026-12-09T18:00:00.000Z',
        denunciada: true,
        removida: true,
      },
      {
        id: RESPOSTA,
        autor: 'instituicao',
        texto: 'Pode ser às 15h',
        enviadaEm: '2026-12-09T18:01:00.000Z',
        denunciada: false,
        removida: false,
      },
    ])
  })

  it('CA-9 · encerrar grava o resultado, a observação, o admin e o momento, só na aberta', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.encerrar(
      DENUNCIA,
      { resultado: 'procedente', observacao: 'Disse o nome.' },
      ADMIN,
    )

    // Assert
    expect(prisma.denuncia.updateMany).toHaveBeenCalledWith({
      where: { id: DENUNCIA, resultado: null },
      data: {
        resultado: 'procedente',
        observacao: 'Disse o nome.',
        encerradaPorId: ADMIN.contaId,
        encerradaEm: expect.any(Date) as Date,
      },
    })
  })

  it('CA-13 · encerrar a que outro admin já encerrou responde 409', async () => {
    // Arrange
    const { service, prisma } = montar(gravada(undefined, true))
    prisma.denuncia.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const tentativa = service.encerrar(
      DENUNCIA,
      { resultado: 'improcedente', observacao: 'Nada demais.' },
      ADMIN,
    )

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
  })

  it('CA-13 · encerrar uma denúncia que não existe responde 404', async () => {
    // Arrange
    const { service, prisma } = montar(null)
    prisma.denuncia.updateMany.mockResolvedValue({ count: 0 })

    // Act
    const tentativa = service.encerrar(
      DENUNCIA,
      { resultado: 'improcedente', observacao: 'Nada demais.' },
      ADMIN,
    )

    // Assert
    await expect(tentativa).rejects.toThrow(NotFoundException)
  })

  it('CA-14 · encerrar registra denuncia.encerrada com a conta e o perfil, sem a observação', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.encerrar(
      DENUNCIA,
      { resultado: 'procedente', observacao: 'Disse o nome.' },
      ADMIN,
    )

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'denuncia.encerrada',
      contaId: ADMIN.contaId,
      perfil: 'admin',
    })
  })
})
