import { ConflictException, UnprocessableEntityException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import type { CadastroDeInstituicao } from '@elos/contratos'
import type { PinoLogger } from 'nestjs-pino'

import type {
  ConsultaDeCnpj,
  ResultadoDaConsulta,
} from '../../compartilhado/cnpj/consulta-de-cnpj.js'
import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { InstituicoesService } from './instituicoes.service.js'

const ATIVA: ResultadoDaConsulta = {
  tipo: 'encontrado',
  razaoSocial: 'ASSOCIACAO EXEMPLO',
  situacao: 'ATIVA',
  codigoNaturezaJuridica: '3999',
  endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
  cep: '60000000',
}

const CADASTRO: CadastroDeInstituicao = {
  cnpj: '11222333000181',
  frente: 'alimentacao',
  responsavel: 'Maria Exemplo',
  email: 'Contato@ONG-Exemplo.org.br',
  senha: 'senha-bem-longa',
  aceiteDosTermos: true,
}

const PENDENTE = {
  id: 'instituicao-1',
  contaId: 'conta-1',
  cnpj: '11222333000181',
  conta: { email: 'contato@ong-exemplo.org.br' },
}

function montar(consulta: ResultadoDaConsulta = ATIVA) {
  const prisma = {
    doador: { findUnique: vi.fn().mockResolvedValue(null) },
    instituicao: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    },
    conta: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'conta-1' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const consultaDeCnpj = { consultar: vi.fn().mockResolvedValue(consulta) }
  const email = { enviar: vi.fn().mockResolvedValue(undefined) }
  const registro = { registrar: vi.fn() }
  const logger = { error: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue('https://elos.exemplo') }
  const service = new InstituicoesService(
    prisma as unknown as PrismaService,
    consultaDeCnpj as unknown as ConsultaDeCnpj,
    email as unknown as EnvioDeEmail,
    registro as unknown as RegistroDeAcoes,
    config as unknown as ConfigService,
    logger as unknown as PinoLogger,
  )
  return { service, prisma, consultaDeCnpj, email, registro, logger }
}

type DadosCriados = {
  data: {
    perfil: string
    situacao: string
    senhaHash: string
    emailConfirmadoEm: Date | null
    instituicao: { create: Record<string, unknown> }
  }
}

function criada(prisma: ReturnType<typeof montar>['prisma']): DadosCriados['data'] {
  const [chamada] = prisma.conta.create.mock.calls[0] as [DadosCriados]
  return chamada.data
}

afterEach(() => {
  vi.useRealTimers()
})

describe('InstituicoesService.cadastrar', () => {
  it('CA-3 · recusa com 422 o CNPJ ativo de natureza jurídica fora da tabela', async () => {
    // Arrange
    const { service, prisma } = montar({ ...ATIVA, codigoNaturezaJuridica: '2062' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(
      new UnprocessableEntityException(
        'Este CNPJ não é de associação, fundação ou organização religiosa. Só essas entidades sem fins lucrativos podem se cadastrar como instituição.',
      ),
    )
    expect(prisma.conta.create).not.toHaveBeenCalled()
  })

  it('CA-6 · recusa com 422 o CNPJ inexistente', async () => {
    // Arrange
    const { service } = montar({ tipo: 'inexistente' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(UnprocessableEntityException)
  })

  it('CA-7 · recusa com 422 o CNPJ baixado', async () => {
    // Arrange
    const { service } = montar({ ...ATIVA, situacao: 'BAIXADA' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(
      new UnprocessableEntityException(
        'Este CNPJ está baixada na Receita Federal. Só CNPJ ativo pode se cadastrar.',
      ),
    )
  })

  it('CA-8 · recusa com 409 o CNPJ que já tem cadastro como doador', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.doador.findUnique.mockResolvedValue({ id: 'doador-1' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(ConflictException)
    expect(prisma.conta.create).not.toHaveBeenCalled()
  })

  it('CA-13 · na frente de alimentação, descarta o responsável técnico enviado', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.cadastrar({
      ...CADASTRO,
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })

    // Assert
    expect(criada(prisma).instituicao.create).toMatchObject({
      responsavelTecnico: null,
      registroNoConselho: null,
    })
  })

  it('CA-15 · cria a conta de instituição pendente, com a frente e o responsável técnico da saúde', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const resposta = await service.cadastrar({
      ...CADASTRO,
      frente: 'saude',
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
    })

    // Assert
    expect(resposta).toEqual({ razaoSocial: 'ASSOCIACAO EXEMPLO', consulta: 'feita' })
    expect(criada(prisma)).toMatchObject({
      perfil: 'instituicao',
      situacao: 'pendente',
      emailConfirmadoEm: null,
      instituicao: {
        create: {
          frente: 'saude',
          responsavelTecnico: 'Joana Exemplo',
          registroNoConselho: 'CRF-CE 12345',
          razaoSocial: 'ASSOCIACAO EXEMPLO',
        },
      },
    })
  })

  it('CA-15 · grava a frente de assistência social no formato do banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.cadastrar({ ...CADASTRO, frente: 'assistencia-social' })

    // Assert
    expect(criada(prisma).instituicao.create).toMatchObject({ frente: 'assistencia_social' })
  })

  it('CA-16 · envia o link de confirmação de 24 horas para o e-mail de acesso', async () => {
    // Arrange
    const { service, email } = montar()

    // Act
    await service.cadastrar(CADASTRO)

    // Assert
    expect(email.enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        para: 'contato@ong-exemplo.org.br',
        texto: expect.stringMatching(
          /válido por 24 horas.*https:\/\/elos\.exemplo\/confirmar-email\?token=/,
        ) as string,
      }),
    )
  })

  it('CA-19 · recusa com 409 o e-mail de outra conta', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.conta.findUnique.mockResolvedValue({ id: 'outra' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(
      new ConflictException(
        'Não foi possível usar este e-mail. Se ele já tem conta, entre ou recupere a senha.',
      ),
    )
  })

  it('CA-20 · guarda a senha só como hash argon2id', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.cadastrar(CADASTRO)

    // Assert
    expect(criada(prisma).senhaHash).toMatch(/^\$argon2id\$/)
  })

  it('CA-21 · com o e-mail falhando, responde do mesmo jeito e registra a falha só com o id', async () => {
    // Arrange
    const { service, email, logger } = montar()
    email.enviar.mockRejectedValue(new Error('caixa fora do ar'))

    // Act
    const resposta = await service.cadastrar(CADASTRO)

    // Assert
    expect(resposta.consulta).toBe('feita')
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.confirmacao.falhou', contaId: 'conta-1' },
      'email.confirmacao.falhou',
    )
  })

  it('CA-22 · com a consulta indisponível, grava pendente com nova tentativa em 30 minutos', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T15:00:00Z') })
    const { service, prisma } = montar({ tipo: 'indisponivel' })

    // Act
    const resposta = await service.cadastrar({
      ...CADASTRO,
      razaoSocial: 'Associação Exemplo',
      endereco: 'Rua Exemplo, 200',
    })

    // Assert
    expect(resposta).toEqual({
      razaoSocial: 'Associação Exemplo',
      consulta: 'pendente',
      proximaTentativa: '2026-12-08T15:30:00.000Z',
    })
    expect(criada(prisma).instituicao.create).toMatchObject({ consulta: 'pendente' })
  })
})

describe('InstituicoesService.tentarConsultasPendentes', () => {
  it('CA-22 · com a BrasilAPI ainda fora, marca nova tentativa em 30 minutos', async () => {
    // Arrange
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T15:00:00Z') })
    const { service, prisma } = montar({ tipo: 'indisponivel' })
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.instituicao.update).toHaveBeenCalledWith({
      where: { id: 'instituicao-1' },
      data: { proximaTentativa: new Date('2026-12-08T15:30:00Z') },
    })
  })

  it('CA-22 · só busca os cadastros que o admin ainda não decidiu', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.instituicao.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ conta: { situacao: 'pendente' } }) as unknown,
      }),
    )
  })

  it('CA-23 · com o CNPJ ativo e a natureza da tabela, grava a razão social e o endereço da consulta', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.instituicao.update).toHaveBeenCalledWith({
      where: { id: 'instituicao-1' },
      data: expect.objectContaining({
        consulta: 'feita',
        razaoSocial: 'ASSOCIACAO EXEMPLO',
        endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
      }) as unknown,
    })
    expect(prisma.conta.updateMany).not.toHaveBeenCalled()
  })

  it('CA-24 · com a natureza fora da tabela, recusa o cadastro e avisa por e-mail', async () => {
    // Arrange
    const { service, prisma, email } = montar({ ...ATIVA, codigoNaturezaJuridica: '2062' })
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith({
      where: { id: 'conta-1', situacao: 'pendente' },
      data: {
        situacao: 'recusada',
        motivoDaRecusa: 'CNPJ não é de associação, fundação ou organização religiosa',
      },
    })
    expect(email.enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        para: 'contato@ong-exemplo.org.br',
        texto: expect.stringContaining(
          'Motivo: CNPJ não é de associação, fundação ou organização religiosa',
        ) as string,
      }),
    )
  })

  it('CA-24 · com a natureza fora da tabela, não troca a razão social pela da consulta', async () => {
    // Arrange
    const { service, prisma } = montar({ ...ATIVA, codigoNaturezaJuridica: '2062' })
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    const [{ data }] = prisma.instituicao.update.mock.calls[0] as [{ data: object }]
    expect(data).not.toHaveProperty('razaoSocial')
  })

  it('CA-25 · com o CNPJ inexistente, recusa com o motivo', async () => {
    // Arrange
    const { service, prisma } = montar({ tipo: 'inexistente' })
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { situacao: 'recusada', motivoDaRecusa: 'CNPJ inexistente na Receita Federal' },
      }),
    )
  })

  it('CA-25 · com o CNPJ suspenso, recusa com a situação no motivo', async () => {
    // Arrange
    const { service, prisma } = montar({ ...ATIVA, situacao: 'SUSPENSA' })
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { situacao: 'recusada', motivoDaRecusa: 'CNPJ suspensa na Receita Federal' },
      }),
    )
  })

  it('CA-25 · não avisa quando o admin decidiu durante a consulta', async () => {
    // Arrange
    const { service, prisma, email } = montar({ tipo: 'inexistente' })
    prisma.instituicao.findMany.mockResolvedValue([PENDENTE])
    prisma.conta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(email.enviar).not.toHaveBeenCalled()
  })
})
