import { ConflictException } from '@nestjs/common'

import { Prisma } from '../../generated/prisma/client.js'

import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { MensagensService } from './mensagens.service.js'

const INSTITUICAO: Sessao = {
  contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
  perfil: 'instituicao',
}
const PROPOSTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const DO_DOADOR = '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081'
const DA_INSTITUICAO = 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192'
const NA_INSTITUICAO = { autor: 'instituicao', propostaId: PROPOSTA } as const

function mensagem(id: string, autor: string, denuncia: { resultado: string | null } | null) {
  return {
    id,
    autor,
    texto: 'Sou da padaria do centro',
    enviadaEm: new Date('2026-12-09T18:00:00Z'),
    denuncia,
  }
}

function montar() {
  const prisma = {
    proposta: {
      findFirst: vi.fn().mockResolvedValue({ id: PROPOSTA, situacao: 'aceita', retiradaEm: null }),
    },
    mensagem: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({ id: DO_DOADOR, denuncia: null }),
      create: vi.fn().mockResolvedValue({
        id: '8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70',
        autor: 'instituicao',
        texto: 'amanhã às 14h30',
        enviadaEm: new Date('2026-12-09T18:00:00Z'),
      }),
    },
    denuncia: {
      create: vi.fn().mockResolvedValue({ id: 'b1704d3c-6f8e-4a2b-9ca3-5e6f708192a3' }),
    },
  }
  const registro = { registrar: vi.fn(), registrarSemConta: vi.fn() }
  const service = new MensagensService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
  )
  return { service, prisma, registro }
}

describe('MensagensService (SPEC-013)', () => {
  it('CA-16 · a mensagem enviada registra mensagem.enviada com a proposta e o perfil, sem o texto', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.enviar(
      { autor: 'instituicao', propostaId: PROPOSTA },
      'amanhã às 14h30',
      INSTITUICAO,
    )

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'mensagem.enviada',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
      propostaId: PROPOSTA,
    })
  })

  it('CA-16 · a mensagem bloqueada registra mensagem.bloqueada, sem o texto, e não grava', async () => {
    // Arrange
    const { service, prisma, registro } = montar()

    // Act
    const tentativa = service.enviar(
      { autor: 'instituicao', propostaId: PROPOSTA },
      'me liga no (85) 99876-5432',
      INSTITUICAO,
    )

    // Assert
    await expect(tentativa).rejects.toThrow('Mensagem não enviada')
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'mensagem.bloqueada',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
      propostaId: PROPOSTA,
    })
    expect(prisma.mensagem.create).not.toHaveBeenCalled()
  })
})

describe('Denúncia na conversa (SPEC-022)', () => {
  it('CA-5 · a mensagem denunciada vem marcada só para quem denunciou', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.mensagem.findMany.mockResolvedValue([
      mensagem(DO_DOADOR, 'doador', { resultado: null }),
      mensagem(DA_INSTITUICAO, 'instituicao', { resultado: null }),
    ])

    // Act
    const conversa = await service.listar(NA_INSTITUICAO, INSTITUICAO)

    // Assert
    expect(conversa.map(({ id, denunciada }) => ({ id, denunciada }))).toEqual([
      { id: DO_DOADOR, denunciada: true },
      { id: DA_INSTITUICAO, denunciada: false },
    ])
  })

  it('CA-10 · a mensagem da denúncia procedente chega removida e sem o texto', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.mensagem.findMany.mockResolvedValue([
      mensagem(DO_DOADOR, 'doador', { resultado: 'procedente' }),
      mensagem(DA_INSTITUICAO, 'instituicao', { resultado: 'improcedente' }),
    ])

    // Act
    const conversa = await service.listar(NA_INSTITUICAO, INSTITUICAO)

    // Assert
    expect(conversa.map(({ texto, removida }) => ({ texto, removida }))).toEqual([
      { texto: '', removida: true },
      { texto: 'Sou da padaria do centro', removida: false },
    ])
  })

  it('CA-4 · a mensagem já denunciada responde 409 e não grava outra', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.mensagem.findFirst.mockResolvedValue({ id: DO_DOADOR, denuncia: { id: 'x' } })

    // Act
    const tentativa = service.denunciar(NA_INSTITUICAO, DO_DOADOR, { motivo: 'outro' }, INSTITUICAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
    expect(prisma.denuncia.create).not.toHaveBeenCalled()
  })

  it('CA-4 · a denúncia gravada ao mesmo tempo por outro pedido responde 409', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.denuncia.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('único', { code: 'P2002', clientVersion: '7' }),
    )

    // Act
    const tentativa = service.denunciar(NA_INSTITUICAO, DO_DOADOR, { motivo: 'outro' }, INSTITUICAO)

    // Assert
    await expect(tentativa).rejects.toThrow(ConflictException)
  })

  it('CA-14 · a denúncia registra denuncia.criada com a conta e o perfil, sem o motivo nem o comentário', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.denunciar(
      NA_INSTITUICAO,
      DO_DOADOR,
      { motivo: 'identificacao', comentario: 'Disse o nome' },
      INSTITUICAO,
    )

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'denuncia.criada',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
    })
  })
})
