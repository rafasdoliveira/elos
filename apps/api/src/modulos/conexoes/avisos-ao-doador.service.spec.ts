import { Logger } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { AvisosAoDoadorService } from './avisos-ao-doador.service.js'

const PROPOSTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OFERTA = '3c1f9e7d-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const CONTA_DO_DOADOR = '0f1e2d3c-4b5a-4968-8776-655443322110'

function montar({ falha = false } = {}) {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
  const erro = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
  const email = {
    enviar: falha
      ? vi.fn().mockRejectedValue(new Error('fora do ar'))
      : vi.fn().mockResolvedValue(undefined),
  }
  const prisma = {
    proposta: {
      findUnique: vi.fn().mockResolvedValue({
        codigoDaEntrega: 'ENT-K7Q2',
        oferta: {
          id: OFERTA,
          produto: 'Pão francês',
          doador: { contaId: CONTA_DO_DOADOR, conta: { email: 'doador@elos.test' } },
        },
      }),
    },
  }
  const service = new AvisosAoDoadorService(
    prisma as unknown as PrismaService,
    email as unknown as EnvioDeEmail,
    { get: () => 'https://elos.test' } as unknown as ConfigService,
  )
  return { service, email, log, erro, prisma }
}

function mensagem(email: { enviar: ReturnType<typeof vi.fn> }) {
  return email.enviar.mock.calls[0]?.[0] as { para: string; assunto: string; texto: string }
}

describe('AvisosAoDoadorService (SPEC-028)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('CA-16 · o cancelamento pelo entregador manda o e-mail com o assunto, o produto, o código, a frase e o link', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.coletaQueNaoVem(PROPOSTA, 'cancelado')

    // Assert
    const { para, assunto, texto } = mensagem(email)
    expect(para).toBe('doador@elos.test')
    expect(assunto).toBe('O entregador não vem mais buscar a sua doação')
    expect(texto).toContain(
      'O entregador cancelou a coleta. Estamos chamando outro entregador, com um código novo.',
    )
    expect(texto).toContain('Produto: Pão francês')
    expect(texto).toContain('Entrega: ENT-K7Q2')
    expect(texto).toContain(`https://elos.test/doador/ofertas/${OFERTA}/entrega`)
  })

  it('CA-16 · a troca pela retirada manda a frase da troca', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.coletaQueNaoVem(PROPOSTA, 'retirada')

    // Assert
    expect(mensagem(email).texto).toContain(
      'A entrega foi trocada pela retirada: o entregador não vem mais. Quem buscar a doação vai informar o código de retirada.',
    )
  })

  it.each(['prazo', 'desistencia'] as const)(
    'CA-16 · a devolução pelo motivo %s manda a frase da doação disponível para outra instituição',
    async (motivo) => {
      // Arrange
      const { service, email } = montar()

      // Act
      await service.coletaQueNaoVem(PROPOSTA, motivo)

      // Assert
      expect(mensagem(email).texto).toContain(
        'Esta entrega não vai mais acontecer: o entregador não vem. A doação volta a ficar disponível para outra instituição.',
      )
    },
  )

  it('CA-16 · a devolução pela validade manda a frase da validade', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.coletaQueNaoVem(PROPOSTA, 'validade')

    // Assert
    expect(mensagem(email).texto).toContain(
      'Esta entrega não vai mais acontecer: a validade da doação terminou.',
    )
  })

  it('CA-16 · o e-mail não leva nada da instituição', async () => {
    // Arrange
    const { service, email, prisma } = montar()

    // Act
    await service.coletaQueNaoVem(PROPOSTA, 'cancelado')

    // Assert
    const [{ select }] = prisma.proposta.findUnique.mock.calls[0] as unknown as [{ select: object }]
    expect(select).not.toHaveProperty('necessidade')
    expect(mensagem(email).texto).not.toMatch(/instituicao\//)
  })

  it('CA-18 · a falha no envio vai ao log como email.coleta.falhou só com o id da conta', async () => {
    // Arrange
    const { service, erro } = montar({ falha: true })

    // Act
    await service.coletaQueNaoVem(PROPOSTA, 'cancelado')

    // Assert
    expect(erro).toHaveBeenCalledWith(
      { acao: 'email.coleta.falhou', contaId: CONTA_DO_DOADOR },
      'email.coleta.falhou',
    )
  })

  it('CA-18 · a falha no envio não interrompe quem chamou', async () => {
    // Arrange
    const { service } = montar({ falha: true })

    // Act
    const envio = service.coletaQueNaoVem(PROPOSTA, 'retirada')

    // Assert
    await expect(envio).resolves.toBeUndefined()
  })

  it('CA-18 · sem o banco, o aviso não interrompe quem chamou e vai ao log sem dados', async () => {
    // Arrange
    const { service, prisma, erro } = montar()
    prisma.proposta.findUnique.mockRejectedValueOnce(new Error('banco fora'))

    // Act
    await service.coletaQueNaoVem(PROPOSTA, 'prazo')

    // Assert
    expect(erro).toHaveBeenCalledWith({ acao: 'email.coleta.falhou' }, 'email.coleta.falhou')
  })

  it.each([
    ['cancelado', 'cancelado'],
    ['retirada', 'retirada'],
    ['prazo', 'devolvida'],
    ['validade', 'devolvida'],
  ] as const)(
    'CA-23 · o envio pelo fim %s registra email.coleta.enviado com a conta e o motivo %s',
    async (fim, motivo) => {
      // Arrange
      const { service, log } = montar()

      // Act
      await service.coletaQueNaoVem(PROPOSTA, fim)

      // Assert
      expect(log).toHaveBeenCalledWith(
        { acao: 'email.coleta.enviado', contaId: CONTA_DO_DOADOR, motivo },
        'email.coleta.enviado',
      )
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/Pão francês|ENT-K7Q2|Rua/)
    },
  )
})
