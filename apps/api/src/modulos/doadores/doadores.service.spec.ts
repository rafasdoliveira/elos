import { ConflictException, UnprocessableEntityException } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import type { CadastroDeDoador } from '@elos/contratos'
import type { PinoLogger } from 'nestjs-pino'

import type {
  ConsultaDeCnpj,
  ResultadoDaConsulta,
} from '../../compartilhado/cnpj/consulta-de-cnpj.js'
import type { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { DoadoresService } from './doadores.service.js'

const ATIVO: ResultadoDaConsulta = {
  tipo: 'encontrado',
  razaoSocial: 'PADARIA EXEMPLO LTDA',
  situacao: 'ATIVA',
  codigoNaturezaJuridica: '2062',
  endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
  cep: '60000000',
}

const CADASTRO: CadastroDeDoador = {
  cnpj: '11222333000181',
  responsavel: 'Maria Exemplo',
  email: 'Contato@Padaria-Exemplo.com.br',
  senha: 'senha-bem-longa',
  aceiteDosTermos: true,
}

const AGORA = new Date('2026-12-07T15:00:00.000Z')

function montar(consulta: ResultadoDaConsulta = ATIVO) {
  const prisma = {
    doador: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    },
    instituicao: { findUnique: vi.fn().mockResolvedValue(null) },
    conta: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'conta-1' }),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  }
  const consultaDeCnpj = { consultar: vi.fn().mockResolvedValue(consulta) }
  const email = { enviar: vi.fn().mockResolvedValue(undefined) }
  const registro = { registrar: vi.fn() }
  const logger = { error: vi.fn(), info: vi.fn(), setContext: vi.fn() }
  const config = { get: vi.fn().mockReturnValue('http://localhost:5173') }
  const service = new DoadoresService(
    prisma as unknown as PrismaService,
    consultaDeCnpj as unknown as ConsultaDeCnpj,
    email as unknown as EnvioDeEmail,
    registro as unknown as RegistroDeAcoes,
    config as unknown as ConfigService,
    logger as unknown as PinoLogger,
  )
  return { service, prisma, consultaDeCnpj, email, registro, logger }
}

describe('DoadoresService.consultarCnpj', () => {
  it('CA-9 (SPEC-004) · devolve já cadastrado para o CNPJ de uma instituição', async () => {
    // Arrange
    const { service, prisma, consultaDeCnpj } = montar()
    prisma.instituicao.findUnique.mockResolvedValue({ id: 'instituicao-1' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toEqual({ resultado: 'ja-cadastrado' })
    expect(consultaDeCnpj.consultar).not.toHaveBeenCalled()
  })

  it('CA-3 (SPEC-004) · para instituição, recusa a natureza jurídica fora da tabela', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const resultado = await service.consultarCnpj('11222333000181', 'instituicao')

    // Assert
    expect(resultado).toEqual({ resultado: 'natureza-recusada' })
  })

  it('CA-4 (SPEC-004) · para instituição, aceita a natureza jurídica da tabela', async () => {
    // Arrange
    const { service } = montar({ ...ATIVO, codigoNaturezaJuridica: '3999' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181', 'instituicao')

    // Assert
    expect(resultado).toMatchObject({ resultado: 'ativo' })
  })

  it('para doador, não confere a natureza jurídica, que só vale para instituição', async () => {
    // Arrange
    const { service } = montar({ ...ATIVO, codigoNaturezaJuridica: '3999' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toMatchObject({ resultado: 'ativo' })
  })

  it('CA-1 · devolve razão social e endereço do CNPJ ativo', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toEqual({
      resultado: 'ativo',
      razaoSocial: 'PADARIA EXEMPLO LTDA',
      endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
    })
  })

  it('CA-3 · devolve inexistente quando a Receita não tem o CNPJ', async () => {
    // Arrange
    const { service } = montar({ tipo: 'inexistente' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toEqual({ resultado: 'inexistente' })
  })

  it('CA-4 · devolve inativo com a situação da Receita', async () => {
    // Arrange
    const { service } = montar({ ...ATIVO, situacao: 'BAIXADA' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toEqual({ resultado: 'inativo', situacao: 'BAIXADA' })
  })

  it('CA-5 · devolve já cadastrado sem consultar a BrasilAPI', async () => {
    // Arrange
    const { service, prisma, consultaDeCnpj } = montar()
    prisma.doador.findUnique.mockResolvedValue({ id: 'doador-1' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toEqual({ resultado: 'ja-cadastrado' })
    expect(consultaDeCnpj.consultar).not.toHaveBeenCalled()
  })

  it('CA-6 · devolve indisponível quando a consulta não responde', async () => {
    // Arrange
    const { service } = montar({ tipo: 'indisponivel' })

    // Act
    const resultado = await service.consultarCnpj('11222333000181')

    // Assert
    expect(resultado).toEqual({ resultado: 'indisponivel' })
  })
})

describe('DoadoresService.cadastrar', () => {
  it('CA-9 (SPEC-004) · responde 409 ao CNPJ cadastrado como instituição', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.instituicao.findUnique.mockResolvedValue({ id: 'instituicao-1' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(ConflictException)
    expect(prisma.conta.create).not.toHaveBeenCalled()
  })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(AGORA)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('CA-7 · cria a conta empresa pendente, sem e-mail confirmado, com os dados da consulta', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const resposta = await service.cadastrar(CADASTRO)

    // Assert
    const dados = prisma.conta.create.mock.calls[0]?.[0].data
    expect(dados).toMatchObject({
      email: 'contato@padaria-exemplo.com.br',
      perfil: 'empresa',
      situacao: 'pendente',
      emailConfirmadoEm: null,
      doador: {
        create: {
          cnpj: '11222333000181',
          razaoSocial: 'PADARIA EXEMPLO LTDA',
          responsavel: 'Maria Exemplo',
          consulta: 'feita',
        },
      },
    })
    expect(resposta).toEqual({ razaoSocial: 'PADARIA EXEMPLO LTDA', consulta: 'feita' })
  })

  it('CA-8 · envia o link de confirmação de uso único, válido por 24 horas', async () => {
    // Arrange
    const { service, prisma, email } = montar()

    // Act
    await service.cadastrar(CADASTRO)

    // Assert
    const token = prisma.conta.create.mock.calls[0]?.[0].data.tokensDeConfirmacao.create
    expect(token.expiraEm).toEqual(new Date('2026-12-08T15:00:00.000Z'))
    const mensagem = email.enviar.mock.calls[0]?.[0]
    expect(mensagem.para).toBe('contato@padaria-exemplo.com.br')
    expect(mensagem.texto).toMatch(/http:\/\/localhost:5173\/confirmar-email\?token=[\w-]{43}/)
    expect(mensagem.texto).not.toContain(token.hash)
  })

  it('CA-9 · guarda a data do aceite e a versão dos termos', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.cadastrar(CADASTRO)

    // Assert
    expect(prisma.conta.create.mock.calls[0]?.[0].data).toMatchObject({
      termosAceitosEm: AGORA,
      versaoDosTermos: '2026-12-10',
    })
  })

  it('CA-4 · recusa com 422 o CNPJ com situação diferente de ativa', async () => {
    // Arrange
    const { service } = montar({ ...ATIVO, situacao: 'BAIXADA' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(
      new UnprocessableEntityException(
        'Este CNPJ está baixada na Receita Federal. Só CNPJ ativo pode se cadastrar.',
      ),
    )
  })

  it('CA-5 · recusa com 409 o CNPJ que já tem cadastro', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.doador.findUnique.mockResolvedValue({ id: 'doador-1' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow(
      new ConflictException(
        'Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.',
      ),
    )
  })

  it('CA-11 · recusa com 409 o e-mail que já pertence a outra conta', async () => {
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

  it('CA-12 · guarda a senha só como hash argon2id', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.cadastrar(CADASTRO)

    // Assert
    const dados = prisma.conta.create.mock.calls[0]?.[0].data
    expect(dados.senhaHash).toMatch(/^\$argon2id\$/)
    expect(JSON.stringify(dados)).not.toContain('senha-bem-longa')
  })

  it('CA-14 · com a consulta indisponível, grava pendente com nova tentativa em 30 minutos', async () => {
    // Arrange
    const { service, prisma } = montar({ tipo: 'indisponivel' })

    // Act
    const resposta = await service.cadastrar({
      ...CADASTRO,
      razaoSocial: 'Padaria Exemplo',
      endereco: 'Rua Exemplo, 100',
    })

    // Assert
    expect(prisma.conta.create.mock.calls[0]?.[0].data.doador.create).toMatchObject({
      razaoSocial: 'Padaria Exemplo',
      endereco: 'Rua Exemplo, 100',
      consulta: 'pendente',
      proximaTentativa: new Date('2026-12-07T15:30:00.000Z'),
    })
    expect(resposta).toEqual({
      razaoSocial: 'Padaria Exemplo',
      consulta: 'pendente',
      proximaTentativa: '2026-12-07T15:30:00.000Z',
    })
  })

  it('CA-6 · com a consulta indisponível, exige razão social e endereço', async () => {
    // Arrange
    const { service } = montar({ tipo: 'indisponivel' })

    // Act
    const cadastro = service.cadastrar(CADASTRO)

    // Assert
    await expect(cadastro).rejects.toThrow('Preencha a razão social e o endereço.')
  })

  it('CA-17 · mantém o cadastro e registra a falha quando o e-mail não sai', async () => {
    // Arrange
    const { service, email, logger } = montar()
    email.enviar.mockRejectedValue(new Error('fora do ar'))

    // Act
    const resposta = await service.cadastrar(CADASTRO)

    // Assert
    expect(resposta.consulta).toBe('feita')
    expect(logger.error).toHaveBeenCalledWith(
      { acao: 'email.confirmacao.falhou', contaId: 'conta-1' },
      'email.confirmacao.falhou',
    )
    expect(JSON.stringify(logger.error.mock.calls)).not.toMatch(/padaria-exemplo|11222333000181/)
  })

  it('registra a ação cadastro.recebido com o id opaco da conta', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.cadastrar(CADASTRO)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'cadastro.recebido',
      contaId: 'conta-1',
      perfil: 'empresa',
    })
  })
})

describe('DoadoresService.tentarConsultasPendentes', () => {
  const PENDENTE = {
    id: 'doador-1',
    contaId: 'conta-1',
    cnpj: '11222333000181',
    conta: { email: 'contato@padaria-exemplo.com.br' },
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(AGORA)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('CA-15 · com o CNPJ ativo, troca razão social e endereço pelos da consulta', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.doador.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.doador.update).toHaveBeenCalledWith({
      where: { id: 'doador-1' },
      data: expect.objectContaining({
        razaoSocial: 'PADARIA EXEMPLO LTDA',
        endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
        consulta: 'feita',
        proximaTentativa: null,
      }),
    })
  })

  it('CA-16 · com o CNPJ inativo, recusa o cadastro e avisa por e-mail com o motivo', async () => {
    // Arrange
    const { service, prisma, email } = montar({ ...ATIVO, situacao: 'BAIXADA' })
    prisma.doador.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith({
      where: { id: 'conta-1', situacao: 'pendente' },
      data: { situacao: 'recusada', motivoDaRecusa: 'CNPJ baixada na Receita Federal' },
    })
    expect(email.enviar.mock.calls[0]?.[0].texto).toContain('CNPJ baixada na Receita Federal')
  })

  it('CA-16 · com o CNPJ inexistente, recusa o cadastro com esse motivo', async () => {
    // Arrange
    const { service, prisma } = montar({ tipo: 'inexistente' })
    prisma.doador.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.conta.updateMany).toHaveBeenCalledWith({
      where: { id: 'conta-1', situacao: 'pendente' },
      data: { situacao: 'recusada', motivoDaRecusa: 'CNPJ inexistente na Receita Federal' },
    })
  })

  it('não refaz a consulta de cadastro que o admin já decidiu (SPEC-003)', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.doador.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ conta: { situacao: 'pendente' } }),
      }),
    )
  })

  it('com o admin decidindo durante a consulta, não troca a decisão nem envia e-mail (SPEC-003)', async () => {
    // Arrange
    const { service, prisma, email, registro } = montar({ ...ATIVO, situacao: 'BAIXADA' })
    prisma.doador.findMany.mockResolvedValue([PENDENTE])
    prisma.conta.updateMany.mockResolvedValue({ count: 0 })

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(email.enviar).not.toHaveBeenCalled()
    expect(registro.registrar).not.toHaveBeenCalled()
  })

  it('CA-14 · com a consulta ainda indisponível, marca nova tentativa em 30 minutos', async () => {
    // Arrange
    const { service, prisma } = montar({ tipo: 'indisponivel' })
    prisma.doador.findMany.mockResolvedValue([PENDENTE])

    // Act
    await service.tentarConsultasPendentes()

    // Assert
    expect(prisma.doador.update).toHaveBeenCalledWith({
      where: { id: 'doador-1' },
      data: { proximaTentativa: new Date('2026-12-07T15:30:00.000Z') },
    })
  })
})
