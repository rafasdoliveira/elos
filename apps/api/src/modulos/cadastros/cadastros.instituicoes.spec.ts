import { ConflictException, NotFoundException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import type { PinoLogger } from 'nestjs-pino'

import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import { CadastrosService } from './cadastros.service.js'

// Cadastros de instituição na fila e na decisão do admin (SPEC-005)
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const ADMIN: Sessao = { contaId: '0f1e2d3c-4b5a-4968-8776-655443322110', perfil: 'admin' }
const MOTIVO = 'Registro no conselho não confere'

type Frente = 'alimentacao' | 'saude' | 'assistencia_social'

function contaDeInstituicao({
  frente = 'saude' as Frente,
  consulta = 'feita' as 'feita' | 'pendente',
  situacao = 'pendente',
} = {}) {
  const saude = frente === 'saude'
  return {
    id: ID,
    email: 'contato@ong-exemplo.org.br',
    situacao,
    criadaEm: new Date('2026-12-08T12:00:00.000Z'),
    doador: null,
    instituicao: {
      razaoSocial: 'ASSOCIACAO EXEMPLO',
      cnpj: '11222333000181',
      endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
      cep: '60000000',
      responsavel: 'Maria Exemplo',
      consulta,
      situacaoCadastral: consulta === 'feita' ? 'ATIVA' : null,
      codigoNaturezaJuridica: consulta === 'feita' ? '3999' : null,
      consultadoEm: consulta === 'feita' ? new Date('2026-12-08T12:00:01.000Z') : null,
      proximaTentativa: consulta === 'pendente' ? new Date('2026-12-08T12:30:00.000Z') : null,
      frente,
      responsavelTecnico: saude ? 'Joana Exemplo' : null,
      registroNoConselho: saude ? 'CRF-CE 12345' : null,
    },
  }
}

function montar(conta: ReturnType<typeof contaDeInstituicao> | null = contaDeInstituicao()) {
  const prisma = {
    conta: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(conta),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const email = { enviar: vi.fn().mockResolvedValue(undefined) }
  const registro = { registrar: vi.fn() }
  const logger = { error: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue('https://elos.exemplo') }
  const service = new CadastrosService(
    prisma as unknown as PrismaService,
    email as unknown as EnvioDeEmail,
    registro as unknown as RegistroDeAcoes,
    config as unknown as ConfigService,
    logger as unknown as PinoLogger,
  )
  return { service, prisma, email, registro }
}

describe('CadastrosService com instituições', () => {
  it('CA-1 · a fila traz doadores e instituições, do mais antigo para o mais novo', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.fila()

    // Assert
    expect(prisma.conta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ perfil: 'instituicao', instituicao: { isNot: null } }]),
        }) as unknown,
        orderBy: { criadaEm: 'asc' },
      }),
    )
  })

  it('CA-1 · a linha da instituição traz o tipo', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findMany.mockResolvedValue([contaDeInstituicao()])

    // Act
    const [linha] = await service.fila()

    // Assert
    expect(linha).toMatchObject({ id: ID, razaoSocial: 'ASSOCIACAO EXEMPLO', tipo: 'instituicao' })
  })

  it('CA-2 · a linha da instituição traz a frente, com assistência social no formato do contrato', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findMany.mockResolvedValue([contaDeInstituicao({ frente: 'assistencia_social' })])

    // Act
    const [linha] = await service.fila()

    // Assert
    expect(linha?.frente).toBe('assistencia-social')
  })

  it('CA-3 · o detalhe exige o e-mail confirmado', async () => {
    // Arrange
    const { service, prisma } = montar(null)

    // Act
    const erro = await service.detalhe(ID).catch((e: unknown) => e)

    // Assert
    expect(erro).toBeInstanceOf(NotFoundException)
    expect(prisma.conta.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ emailConfirmadoEm: { not: null } }) as unknown,
      }),
    )
  })

  it('CA-4 · fora da saúde, o detalhe traz a frente e a natureza, sem o responsável técnico', async () => {
    // Arrange
    const { service } = montar(contaDeInstituicao({ frente: 'alimentacao' }))

    // Act
    const detalhe = await service.detalhe(ID)

    // Assert
    expect(detalhe).toMatchObject({
      tipo: 'instituicao',
      frente: 'alimentacao',
      codigoNaturezaJuridica: '3999',
      responsavelTecnico: null,
      registroNoConselho: null,
    })
  })

  it('CA-5 · na saúde, o detalhe traz o responsável técnico e o registro no conselho', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const detalhe = await service.detalhe(ID)

    // Assert
    expect(detalhe).toMatchObject({
      frente: 'saude',
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })
  })

  it('CA-6 · aprova a instituição com o admin e a hora, e envia o e-mail de aprovação', async () => {
    // Arrange
    const { service, prisma, email } = montar()

    // Act
    await service.aprovar(ID, ADMIN)

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { situacao: 'aprovada', decididaPor: ADMIN.contaId, decididaEm: expect.any(Date) },
      }),
    )
    expect(email.enviar).toHaveBeenCalledWith(
      expect.objectContaining({ para: 'contato@ong-exemplo.org.br' }),
    )
  })

  it('CA-8 · recusa aprovar a instituição com a consulta do CNPJ pendente', async () => {
    // Arrange
    const { service, prisma } = montar(contaDeInstituicao({ consulta: 'pendente' }))

    // Act
    const aprovacao = service.aprovar(ID, ADMIN)

    // Assert
    await expect(aprovacao).rejects.toThrow(
      new ConflictException('A consulta do CNPJ ainda não foi feita. Aprove depois dela.'),
    )
    expect(prisma.conta.updateMany).not.toHaveBeenCalled()
  })

  it('CA-9 · recusa a instituição com o motivo, o admin e a hora, e envia o e-mail', async () => {
    // Arrange
    const { service, prisma, email } = montar()

    // Act
    await service.recusar(ID, MOTIVO, ADMIN)

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith({
      where: { id: ID, situacao: 'pendente' },
      data: {
        situacao: 'recusada',
        motivoDaRecusa: MOTIVO,
        decididaPor: ADMIN.contaId,
        decididaEm: expect.any(Date),
      },
    })
    expect(email.enviar).toHaveBeenCalledWith(
      expect.objectContaining({ texto: `Seu cadastro não foi aprovado. Motivo: ${MOTIVO}` }),
    )
  })

  it('CA-11 · o log da recusa leva só o id e o perfil do admin', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.recusar(ID, MOTIVO, ADMIN)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'cadastro.recusado',
      contaId: ADMIN.contaId,
      perfil: 'admin',
    })
  })

  it('CA-11 · o log da aprovação leva só o id e o perfil do admin', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.aprovar(ID, ADMIN)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'cadastro.aprovado',
      contaId: ADMIN.contaId,
      perfil: 'admin',
    })
  })

  it('CA-12 · instituição já decidida responde 409 sem gravar nem enviar e-mail', async () => {
    // Arrange
    const { service, prisma, email } = montar(contaDeInstituicao({ situacao: 'aprovada' }))

    // Act
    const aprovacao = service.aprovar(ID, ADMIN)

    // Assert
    await expect(aprovacao).rejects.toThrow(
      new ConflictException('Este cadastro já foi analisado.'),
    )
    expect(prisma.conta.updateMany).not.toHaveBeenCalled()
    expect(email.enviar).not.toHaveBeenCalled()
  })
})
