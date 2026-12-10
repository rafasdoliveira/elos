import {
  CotacaoVencida,
  EntregasIndisponivel,
  type ServicoDeEntregas,
} from '../../compartilhado/entregas/servico-de-entregas.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import type { AvisosAoDoadorService } from './avisos-ao-doador.service.js'
import { DevolucaoService } from './devolucao.service.js'
import { PropostasService, motivoSemEntrega } from './propostas.service.js'

const INSTITUICAO: Sessao = {
  contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
  perfil: 'instituicao',
}
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const AGORA = new Date('2026-12-09T12:00:00Z')

const COTACAO = '3c1f9e7d-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

// Aceita, sem forma escolhida, de moto, com CEP e telefone nas duas pontas (SPEC-019)
function aceita(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    situacao: 'aceita',
    chegada: null,
    entregueEm: null,
    oferta: {
      modo: 'moto',
      telefoneParaColeta: '(85) 90000-0001',
      itens: [
        {
          quantidade: 10,
          pesoDaUnidade: 0.5,
          comprimento: 30,
          largura: 20,
          altura: 10,
          refrigerado: false,
        },
      ],
      doador: { endereco: 'Rua do Doador, 10 · Centro · Fortaleza/CE', cep: '60000000' },
    },
    necessidade: {
      instituicao: { endereco: 'Rua da Instituição, 20 · Benfica · Fortaleza/CE', cep: '60020000' },
    },
    ...dados,
  }
}

function montar() {
  const tx = {
    proposta: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    necessidade: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    oferta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    situacaoDaEntrega: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
  }
  const prisma = {
    valorConfirmado: { create: vi.fn().mockResolvedValue({}) },
    situacaoDaEntrega: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    proposta: {
      findFirst: vi.fn().mockResolvedValue({
        situacao: 'pendente',
        prazo: new Date('2026-12-09T14:00:00Z'),
        ofertaId: 'oferta',
        necessidadeId: 'necessidade',
        oferta: { modo: 'moto' },
        necessidade: { id: 'necessidade', quantidade: 60, atendido: 0 },
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn((gravar: (cliente: typeof tx) => Promise<void>) => gravar(tx)),
  }
  const registro = { registrar: vi.fn() }
  const entregas = {
    cotar: vi.fn().mockResolvedValue({
      id: COTACAO,
      veiculo: 'moto',
      valorEmCentavos: 1308,
      prazoEmMinutos: 40,
      validaAte: '2026-12-09T12:15:00.000Z',
    }),
    pedir: vi.fn().mockResolvedValue({
      referencia: ID,
      codigo: 'ENT-7K2M',
      veiculo: 'moto',
      valorEmCentavos: 1308,
      situacao: 'recebido',
    }),
  }
  const avisos = { coletaQueNaoVem: vi.fn().mockResolvedValue(undefined) }
  const doador = avisos as unknown as AvisosAoDoadorService
  const service = new PropostasService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
    entregas as unknown as ServicoDeEntregas,
    new DevolucaoService(prisma as unknown as PrismaService, doador),
    doador,
  )
  return { service, registro, prisma, tx, entregas, avisos }
}

describe('PropostasService', () => {
  it('CA-18 · o aceite registra proposta.aceita só com a conta e o perfil', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.aceitar(ID, 60, INSTITUICAO, AGORA)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'proposta.aceita',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
    })
  })

  it('CA-18 · a recusa registra proposta.recusada só com a conta e o perfil', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.recusar(ID, INSTITUICAO, AGORA)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'proposta.recusada',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
    })
  })

  it('CA-1 · o aceite da oferta de moto não sorteia o código: a instituição ainda escolhe', async () => {
    // Arrange
    const { service, tx } = montar()

    // Act
    await service.aceitar(ID, 60, INSTITUICAO, AGORA)

    // Assert
    const dados = tx.proposta.updateMany.mock.calls[0][0].data
    expect(dados.codigoDeRetirada).toBeUndefined()
    expect(dados.chegada).toBeUndefined()
  })

  it('CA-2 · o aceite da oferta só de retirada já escolhe a retirada e sorteia o código', async () => {
    // Arrange
    const { service, prisma, tx } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce({
      situacao: 'pendente',
      prazo: new Date('2026-12-09T14:00:00Z'),
      ofertaId: 'oferta',
      oferta: { modo: 'retirada' },
      necessidade: { id: 'necessidade', quantidade: 60, atendido: 0 },
    })

    // Act
    await service.aceitar(ID, 60, INSTITUICAO, AGORA)

    // Assert
    const dados = tx.proposta.updateMany.mock.calls[0][0].data
    expect(dados.chegada).toBe('retirada')
    expect(dados.codigoDeRetirada).toMatch(/^[A-Z2-9]{6}$/)
  })

  it('CA-1 · a cotação traz o veículo, o valor e o prazo do serviço de entregas', async () => {
    // Arrange
    const { service, prisma, entregas } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita())

    // Act
    const cotacao = await service.cotacao(ID, INSTITUICAO)

    // Assert
    expect(cotacao).toEqual({
      disponivel: true,
      cotacao: COTACAO,
      veiculo: 'moto',
      valorEmCentavos: 1308,
      prazoEmMinutos: 40,
    })
    expect(entregas.cotar).toHaveBeenCalledWith({
      veiculo: 'moto',
      coleta: { cep: '60000000' },
      entrega: { cep: '60020000' },
    })
  })

  it('CA-3 · sem o CEP da instituição, a cotação diz que só a retirada vale, sem chamar o serviço', async () => {
    // Arrange
    const { service, prisma, entregas } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(
      aceita({ necessidade: { instituicao: { endereco: 'Rua', cep: null } } }),
    )

    // Act
    const cotacao = await service.cotacao(ID, INSTITUICAO)

    // Assert
    expect(cotacao).toEqual({ disponivel: false, motivo: 'dados' })
    expect(entregas.cotar).not.toHaveBeenCalled()
  })

  it('CA-4 · o serviço fora do ar vira 503 com a mensagem para tentar de novo', async () => {
    // Arrange
    const { service, prisma, entregas } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita())
    entregas.cotar.mockRejectedValueOnce(new EntregasIndisponivel())

    // Act
    const resultado = service.cotacao(ID, INSTITUICAO)

    // Assert
    await expect(resultado).rejects.toMatchObject({
      status: 503,
      message: 'Não foi possível cotar a entrega agora. Tente de novo ou escolha a retirada.',
    })
  })

  it('CA-11 · o pedido leva ao serviço só endereço, CEP e contato de cada ponta, e os itens', async () => {
    // Arrange
    const { service, prisma, entregas } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita())

    // Act
    await service.pedirEntrega(ID, { cotacao: COTACAO, telefone: '(85) 90000-0002' }, INSTITUICAO)

    // Assert
    expect(entregas.pedir).toHaveBeenCalledWith({
      referencia: ID,
      cotacao: COTACAO,
      coleta: {
        endereco: 'Rua do Doador, 10 · Centro · Fortaleza/CE',
        cep: '60000000',
        contato: '(85) 90000-0001',
      },
      entrega: {
        endereco: 'Rua da Instituição, 20 · Benfica · Fortaleza/CE',
        cep: '60020000',
        contato: '(85) 90000-0002',
      },
      itens: { volumes: 10, pesoEmKg: 5, volumeEmM3: 0.06 },
    })
  })

  it('CA-6 · o pedido grava a entrega com o código, o valor e a situação do serviço', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita())

    // Act
    await service.pedirEntrega(ID, { cotacao: COTACAO, telefone: '(85) 90000-0002' }, INSTITUICAO)

    // Assert
    expect(prisma.proposta.updateMany).toHaveBeenCalledWith({
      where: { id: ID, situacao: 'aceita', chegada: null },
      data: {
        chegada: 'entrega',
        codigoDaEntrega: 'ENT-7K2M',
        valorDaEntregaEmCentavos: 1308,
        situacaoDaEntrega: 'recebido',
        referenciaDaEntrega: ID,
        valorConfirmadoEmCentavos: 1308,
        telefoneDaEntrega: '(85) 90000-0002',
      },
    })
  })

  it('CA-8 · a cotação vencida vira 409 com a mensagem para confirmar o novo valor', async () => {
    // Arrange
    const { service, prisma, entregas } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita())
    entregas.pedir.mockRejectedValueOnce(new CotacaoVencida())

    // Act
    const resultado = service.pedirEntrega(
      ID,
      { cotacao: COTACAO, telefone: '(85) 90000-0002' },
      INSTITUICAO,
    )

    // Assert
    await expect(resultado).rejects.toMatchObject({
      status: 409,
      message: 'A cotação venceu. Confira o novo valor e confirme de novo.',
    })
  })

  it('CA-10 · com a forma já escolhida, a retirada responde 409', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita({ chegada: 'entrega' }))

    // Act
    const resultado = service.escolherRetirada(ID, INSTITUICAO)

    // Assert
    await expect(resultado).rejects.toMatchObject({
      status: 409,
      message: 'A forma de chegada já foi escolhida.',
    })
  })

  it('CA-9 · a escolha da retirada sorteia o código', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce(aceita())

    // Act
    await service.escolherRetirada(ID, INSTITUICAO)

    // Assert
    const dados = prisma.proposta.updateMany.mock.calls[0][0].data
    expect(dados.chegada).toBe('retirada')
    expect(dados.codigoDeRetirada).toMatch(/^[A-Z2-9]{6}$/)
  })

  it('CA-14 · a entrega concluída grava quando chegou e conclui a oferta', async () => {
    // Arrange
    const { service, prisma, tx } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce({
      id: ID,
      ofertaId: 'oferta',
      entregueEm: null,
    })

    // Act
    await service.registrarEvento({
      referencia: ID,
      codigo: 'ENT-7K2M',
      situacao: 'entregue',
      em: '2026-12-09T13:00:00.000Z',
    })

    // Assert
    expect(tx.proposta.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: {
        situacaoDaEntrega: 'entregue',
        telefoneDaEntrega: null,
        entregueEm: new Date('2026-12-09T13:00:00.000Z'),
      },
    })
    expect(tx.oferta.updateMany).toHaveBeenCalledWith({
      where: { id: 'oferta', situacao: 'conectada' },
      data: { situacao: 'concluida' },
    })
  })

  it('CA-14 · a situação intermediária só atualiza a situação da entrega', async () => {
    // Arrange
    const { service, prisma, tx } = montar()
    prisma.proposta.findFirst.mockResolvedValueOnce({
      id: ID,
      ofertaId: 'oferta',
      entregueEm: null,
    })

    // Act
    await service.registrarEvento({
      referencia: ID,
      codigo: 'ENT-7K2M',
      situacao: 'coletado',
      em: '2026-12-09T12:30:00.000Z',
    })

    // Assert
    expect(tx.proposta.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: { situacaoDaEntrega: 'coletado' },
    })
    expect(tx.oferta.updateMany).not.toHaveBeenCalled()
  })

  describe('a coleta da entrega (SPEC-028)', () => {
    const PROPOSTA_DA_ENTREGA = {
      id: ID,
      ofertaId: 'oferta',
      entregueEm: null,
      telefoneDaEntrega: '(85) 90000-0002',
      referenciaEmEnvio: null,
      falhouEm: null,
    }

    function evento(situacao: string, extra: object = {}) {
      return {
        referencia: ID,
        codigo: 'ENT-7K2M',
        situacao: situacao as 'recebido',
        em: '2026-12-09T12:30:00.000Z',
        ...extra,
      }
    }

    it('CA-7 · o aviso de entregador designado grava a previsão da coleta', async () => {
      // Arrange
      const { service, prisma, tx } = montar()
      prisma.proposta.findFirst.mockResolvedValueOnce(PROPOSTA_DA_ENTREGA)

      // Act
      await service.registrarEvento(
        evento('entregador-designado', { coletaPrevistaEm: '2026-12-09T12:40:00.000Z' }),
        AGORA,
      )

      // Assert
      expect(tx.proposta.update).toHaveBeenCalledWith({
        where: { id: ID },
        data: {
          situacaoDaEntrega: 'entregador-designado',
          coletaPrevistaEm: new Date('2026-12-09T12:40:00.000Z'),
        },
      })
    })

    it('CA-21 · o aviso de entregador designado sem previsão apaga a do pedido anterior', async () => {
      // Arrange
      const { service, prisma, tx } = montar()
      prisma.proposta.findFirst.mockResolvedValueOnce(PROPOSTA_DA_ENTREGA)

      // Act
      await service.registrarEvento(evento('entregador-designado'), AGORA)

      // Assert
      expect(tx.proposta.update).toHaveBeenCalledWith({
        where: { id: ID },
        data: { situacaoDaEntrega: 'entregador-designado', coletaPrevistaEm: null },
      })
    })

    it('CA-16 · o cancelamento pelo entregador avisa o doador', async () => {
      // Arrange
      const { service, prisma, avisos } = montar()
      prisma.proposta.findFirst.mockResolvedValueOnce(PROPOSTA_DA_ENTREGA)

      // Act
      await service.registrarEvento(evento('cancelado'), AGORA)

      // Assert
      expect(avisos.coletaQueNaoVem).toHaveBeenCalledWith(ID, 'cancelado')
    })

    it('CA-17 · sem entregador antes de algum ser designado, o doador não recebe e-mail', async () => {
      // Arrange
      const { service, prisma, avisos } = montar()
      prisma.proposta.findFirst.mockResolvedValueOnce(PROPOSTA_DA_ENTREGA)

      // Act
      await service.registrarEvento(evento('sem-entregador'), AGORA)

      // Assert
      expect(avisos.coletaQueNaoVem).not.toHaveBeenCalled()
    })

    it('CA-17 · o segundo aviso do mesmo cancelamento não manda outro e-mail', async () => {
      // Arrange
      const { service, prisma, tx, avisos } = montar()
      prisma.proposta.findFirst.mockResolvedValueOnce(PROPOSTA_DA_ENTREGA)
      tx.situacaoDaEntrega.createMany.mockResolvedValueOnce({ count: 0 })

      // Act
      await service.registrarEvento(evento('cancelado'), AGORA)

      // Assert
      expect(avisos.coletaQueNaoVem).not.toHaveBeenCalled()
    })

    it('CA-16 · a troca pela retirada avisa o doador', async () => {
      // Arrange
      const { service, avisos } = montar()

      // Act
      await service.trocarPorRetirada(ID, INSTITUICAO, AGORA)

      // Assert
      expect(avisos.coletaQueNaoVem).toHaveBeenCalledWith(ID, 'retirada')
    })

    it('CA-16 · a troca recusada não avisa o doador', async () => {
      // Arrange
      const { service, prisma, avisos } = montar()
      prisma.proposta.updateMany.mockResolvedValueOnce({ count: 0 })

      // Act
      const troca = service.trocarPorRetirada(ID, INSTITUICAO, AGORA)

      // Assert
      await expect(troca).rejects.toThrow()
      expect(avisos.coletaQueNaoVem).not.toHaveBeenCalled()
    })
  })

  it('CA-18 · a troca pela retirada vai ao log só com a conta, o perfil e a proposta', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.trocarPorRetirada(ID, INSTITUICAO, AGORA)

    // Assert
    expect(registro.registrar).toHaveBeenCalledWith({
      acao: 'proposta.trocada_por_retirada',
      contaId: INSTITUICAO.contaId,
      perfil: 'instituicao',
      propostaId: ID,
    })
  })
})

describe('motivoSemEntrega', () => {
  const DADOS = {
    modo: 'moto',
    telefoneParaColeta: '(85) 90000-0001',
    itens: [{ refrigerado: false }],
    cepDoDoador: '60000000',
    cepDaInstituicao: '60020000',
  }

  it('CA-2 · a oferta só de retirada com item refrigerado dá o motivo refrigerado', () => {
    // Act
    const motivo = motivoSemEntrega({ ...DADOS, modo: 'retirada', itens: [{ refrigerado: true }] })

    // Assert
    expect(motivo).toBe('refrigerado')
  })

  it('CA-2 · a oferta só de retirada sem item refrigerado está acima do limite do carro', () => {
    // Act
    const motivo = motivoSemEntrega({ ...DADOS, modo: 'retirada' })

    // Assert
    expect(motivo).toBe('limite')
  })

  it('CA-3 · sem o telefone para a coleta, só a retirada', () => {
    // Act
    const motivo = motivoSemEntrega({ ...DADOS, telefoneParaColeta: null })

    // Assert
    expect(motivo).toBe('dados')
  })

  it('CA-1 · com CEP nas duas pontas e telefone, a entrega é oferecida', () => {
    // Act
    const motivo = motivoSemEntrega(DADOS)

    // Assert
    expect(motivo).toBeUndefined()
  })
})
