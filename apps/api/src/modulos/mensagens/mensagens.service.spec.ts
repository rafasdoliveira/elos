import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { MensagensService } from './mensagens.service.js'

const INSTITUICAO: Sessao = {
  contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
  perfil: 'instituicao',
}
const PROPOSTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

function montar() {
  const prisma = {
    proposta: {
      findFirst: vi.fn().mockResolvedValue({ id: PROPOSTA, situacao: 'aceita', retiradaEm: null }),
    },
    mensagem: {
      create: vi.fn().mockResolvedValue({
        id: '8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70',
        autor: 'instituicao',
        texto: 'amanhã às 14h30',
        enviadaEm: new Date('2026-12-09T18:00:00Z'),
      }),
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
