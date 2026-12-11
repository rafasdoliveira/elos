import { NotFoundException } from '@nestjs/common'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { AdministracaoService } from './administracao.service.js'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OFERTA = '0f1e2d3c-4b5a-4968-8776-655443322110'
const NECESSIDADE = 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192'

function oferta(situacao = 'disponivel' as const) {
  return {
    id: OFERTA,
    produto: 'Pão francês',
    categoria: 'alimentos' as const,
    situacao,
    validade: new Date('2026-12-20T00:00:00Z'),
    criadaEm: new Date('2026-12-11T12:00:00Z'),
    doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
  }
}

function necessidade() {
  return {
    id: NECESSIDADE,
    descricao: 'Arroz e feijão',
    categoria: 'alimentos' as const,
    prioridade: 'alta' as const,
    quantidade: 10,
    atendido: 2,
    unidade: 'kg' as const,
    situacao: 'aberta' as const,
    criadaEm: new Date('2026-12-11T12:00:00Z'),
    instituicao: { razaoSocial: 'Projeto Semear', cnpj: '22333444000182' },
  }
}

function conexao() {
  return {
    id: ID,
    situacao: 'aceita' as const,
    prazo: new Date('2026-12-12T12:00:00Z'),
    criadaEm: new Date('2026-12-11T12:00:00Z'),
    chegada: 'retirada' as const,
    situacaoDaEntrega: null,
    retiradaEm: new Date('2026-12-11T18:00:00Z'),
    entregueEm: null,
    oferta: {
      produto: 'Pão francês',
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
    },
    necessidade: {
      descricao: 'Arroz e feijão',
      instituicao: { razaoSocial: 'Projeto Semear', cnpj: '22333444000182' },
    },
  }
}

function detalhe() {
  return {
    ...conexao(),
    pontuacao: 90,
    prioridade: 100,
    urgencia: 86,
    proximidade: 100,
    equidade: 75,
    pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
    diasSemDoacao: 10,
    aceitasEm30Dias: 1,
    respondidaEm: new Date('2026-12-11T13:00:00Z'),
    expiradaEm: null,
    devolvidaEm: null,
    motivoDaDevolucao: null,
    oferta: {
      id: OFERTA,
      produto: 'Pão francês',
      categoria: 'alimentos' as const,
      validade: new Date('2026-12-20T00:00:00Z'),
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
    },
    necessidade: {
      id: NECESSIDADE,
      descricao: 'Arroz e feijão',
      categoria: 'alimentos' as const,
      prioridade: 'alta' as const,
      quantidade: 10,
      atendido: 2,
      unidade: 'kg' as const,
      instituicao: { razaoSocial: 'Projeto Semear', cnpj: '22333444000182' },
    },
    situacoesDaEntrega: [],
    valoresConfirmados: [],
    mensagens: [
      {
        id: '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081',
        autor: 'instituicao' as const,
        texto: 'Pode ser às 15h?',
        enviadaEm: new Date('2026-12-11T14:00:00Z'),
        denuncia: { resultado: 'procedente' as const },
      },
    ],
  }
}

function montar(dados: object = detalhe()) {
  const prisma = {
    oferta: { findMany: vi.fn().mockResolvedValue([oferta()]) },
    necessidade: { findMany: vi.fn().mockResolvedValue([necessidade()]) },
    proposta: {
      findMany: vi.fn().mockResolvedValue([conexao()]),
      findFirst: vi.fn().mockResolvedValue(dados),
    },
  }
  const service = new AdministracaoService(prisma as unknown as PrismaService)
  return { service, prisma }
}

function detalheDaEntrega() {
  return {
    ...detalhe(),
    chegada: 'entrega' as const,
    retiradaEm: null,
    devolvidaEm: new Date('2026-12-13T10:00:00Z'),
    motivoDaDevolucao: 'validade',
    pesos: null,
    situacoesDaEntrega: [
      { situacao: 'recebido', em: new Date('2026-12-11T13:30:00Z') },
      { situacao: 'entregue', em: new Date('2026-12-11T19:00:00Z') },
    ],
    valoresConfirmados: [{ valorEmCentavos: 2550, confirmadoEm: new Date('2026-12-11T14:30:00Z') }],
  }
}

describe('AdministracaoService', () => {
  it('CA-1 · lista as ofertas e filtra pelo doador sem diferenciar acentos', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const ofertas = await service.listarOfertas({ busca: 'padaria' })

    // Assert
    expect(ofertas).toHaveLength(1)
    expect(ofertas[0]).toMatchObject({
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA' },
      situacao: 'disponivel',
      validade: '2026-12-20',
    })
  })

  it('CA-2 · traduz a situação da oferta para o contrato e filtra no banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.listarOfertas({ situacao: 'em-proposta' })

    // Assert
    expect(prisma.oferta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { situacao: 'em_proposta' } }),
    )
  })

  it('CA-5 · lista as necessidades com instituição e prioridade', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const necessidades = await service.listarNecessidades({})

    // Assert
    expect(necessidades[0]).toMatchObject({
      instituicao: { razaoSocial: 'Projeto Semear' },
      prioridade: 'alta',
      situacao: 'aberta',
    })
  })

  it('CA-9 · lista as conexões com o andamento da retirada', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const conexoes = await service.listarConexoes({})

    // Assert
    expect(conexoes[0]).toMatchObject({
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA' },
      instituicao: { razaoSocial: 'Projeto Semear' },
      chegada: 'retirada',
      retiradaEm: '2026-12-11T18:00:00.000Z',
    })
  })

  it('CA-3 · detalha a pontuação, os pesos, a linha do tempo e a conversa', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const auditoria = await service.detalhe(ID)

    // Assert
    expect(auditoria.pontuacao.total).toBe(90)
    expect(auditoria.pontuacao.componentes).toHaveLength(4)
    expect(auditoria.pontuacao.pesos).toEqual({
      prioridade: 30,
      urgencia: 25,
      proximidade: 20,
      equidade: 25,
    })
    expect(auditoria.linhaDoTempo.map((evento) => evento.texto)).toEqual(
      expect.arrayContaining(['Proposta criada', 'Proposta aceita', 'Retirada escolhida']),
    )
    expect(auditoria.conversa[0]).toMatchObject({
      autor: 'instituicao',
      removida: true,
    })
  })

  it('CA-10 · conexão inexistente responde 404', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(null)

    // Act
    const promessa = service.detalhe(ID)

    // Assert
    await expect(promessa).rejects.toBeInstanceOf(NotFoundException)
  })

  it('CA-10 · identificador fora do formato responde 404 sem consultar o banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const promessa = service.detalhe('nao-e-uuid')

    // Assert
    await expect(promessa).rejects.toBeInstanceOf(NotFoundException)
    expect(prisma.proposta.findFirst).not.toHaveBeenCalled()
  })

  it('CA-4 · busca pelo CNPJ com máscara encontra o doador', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const ofertas = await service.listarOfertas({ busca: '11.222.333/0001-81' })

    // Assert
    expect(ofertas).toHaveLength(1)
  })

  it('CA-6 · busca sem correspondência devolve a lista vazia', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const ofertas = await service.listarOfertas({ busca: 'mercado central' })

    // Assert
    expect(ofertas).toEqual([])
  })

  it('CA-5 · medicamentos ficam fora das ofertas do admin', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const ofertas = await service.listarOfertas({ categoria: 'medicamentos' })

    // Assert
    expect(ofertas).toEqual([])
    expect(prisma.oferta.findMany).not.toHaveBeenCalled()
  })

  it('CA-7 · medicamentos ficam fora das necessidades do admin', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const necessidades = await service.listarNecessidades({ categoria: 'medicamentos' })

    // Assert
    expect(necessidades).toEqual([])
    expect(prisma.necessidade.findMany).not.toHaveBeenCalled()
  })

  it('CA-7 · filtra as necessidades em andamento traduzindo a situação', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.listarNecessidades({ situacao: 'em-andamento' })

    // Assert
    expect(prisma.necessidade.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { situacao: 'em_andamento' } }),
    )
  })

  it('CA-9 · filtra as conexões pela situação', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    await service.listarConexoes({ situacao: 'recusada' })

    // Assert
    expect(prisma.proposta.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { situacao: 'recusada' } }),
    )
  })

  it('CA-11 · busca as conexões pelo CNPJ do doador ou da instituição', async () => {
    // Arrange
    const { service } = montar()

    // Act
    const conexoes = await service.listarConexoes({ busca: '22.333.444/0001-82' })

    // Assert
    expect(conexoes).toHaveLength(1)
  })

  it('CA-3 · detalha a entrega com devolução, valor confirmado e instituição que deixou vencer', async () => {
    // Arrange
    const { service, prisma } = montar(detalheDaEntrega())
    prisma.proposta.findMany.mockResolvedValueOnce([
      {
        situacao: 'expirada',
        respondidaEm: null,
        expiradaEm: new Date('2026-12-10T12:00:00Z'),
        criadaEm: new Date('2026-12-09T12:00:00Z'),
        necessidade: { instituicao: { razaoSocial: 'Instituto Anterior' } },
      },
    ])

    // Act
    const auditoria = await service.detalhe(ID)

    // Assert
    expect(auditoria.pontuacao.pesos).toBeNull()
    expect(auditoria.anteriores).toEqual([
      {
        instituicao: 'Instituto Anterior',
        situacao: 'expirada',
        em: '2026-12-10T12:00:00.000Z',
      },
    ])
    expect(auditoria.linhaDoTempo.map((evento) => evento.texto)).toEqual(
      expect.arrayContaining([
        'Entrega escolhida',
        'Entrega: Entregue',
        'Valor da entrega confirmado: R$ 25,50',
        'Doação devolvida: a validade venceu',
      ]),
    )
  })
})
