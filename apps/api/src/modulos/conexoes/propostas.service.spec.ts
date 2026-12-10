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

// A proposta como o buscar a lê do banco: aceita, de moto, sem forma escolhida e com a validade
// longe (SPEC-011, SPEC-012, SPEC-019, SPEC-025, SPEC-026)
function encontrada(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    situacao: 'aceita',
    prazo: new Date('2026-12-09T14:00:00Z'),
    pontuacao: 72,
    prioridade: 80,
    urgencia: 60,
    proximidade: 70,
    equidade: 75,
    diasSemDoacao: 12,
    aceitasEm30Dias: 1,
    codigoDeRetirada: null,
    retiradaEm: null,
    chegada: null,
    codigoDaEntrega: null,
    valorDaEntregaEmCentavos: null,
    situacaoDaEntrega: null,
    entregueEm: null,
    referenciaEmEnvio: null,
    valorConfirmadoEmCentavos: null,
    novaCotacaoEmCentavos: null,
    proximaTentativaEm: null,
    esperaAte: null,
    quantidadeAceita: null,
    motivoDaDevolucao: null,
    situacoesDaEntrega: [],
    oferta: {
      produto: 'Arroz',
      categoria: 'alimentos',
      validade: new Date('2027-03-01T00:00:00Z'),
      modo: 'moto',
      telefoneParaColeta: '(85) 90000-0001',
      itens: [{ refrigerado: false }],
      doador: { endereco: 'Rua do Doador, 10 · Centro · Fortaleza/CE', cep: '60000000' },
    },
    necessidade: {
      descricao: 'Arroz para as refeições',
      quantidade: 60,
      atendido: 10,
      unidade: 'kg',
      prioridade: 'alta',
      instituicao: { cep: '60020000' },
    },
    ...dados,
  }
}

const ENTREGA = {
  chegada: 'entrega',
  codigoDaEntrega: 'ENT-7K2M',
  valorDaEntregaEmCentavos: 1308,
}

async function buscar(dados: Record<string, unknown> = {}) {
  const { service, prisma } = montar()
  prisma.proposta.findFirst.mockResolvedValue(encontrada(dados))
  return service.buscar(ID, INSTITUICAO, AGORA)
}

describe('PropostasService.buscar', () => {
  it('responde 404 sem a proposta da instituição', async () => {
    // Arrange
    const { service, prisma } = montar()
    prisma.proposta.findFirst.mockResolvedValue(null)

    // Act
    const busca = service.buscar(ID, INSTITUICAO, AGORA)

    // Assert
    await expect(busca).rejects.toMatchObject({ status: 404 })
  })

  it('responde 404 com um id fora do formato, sem ir ao banco', async () => {
    // Arrange
    const { service, prisma } = montar()

    // Act
    const busca = service.buscar('1', INSTITUICAO, AGORA)

    // Assert
    await expect(busca).rejects.toMatchObject({ status: 404 })
    expect(prisma.proposta.findFirst).not.toHaveBeenCalled()
  })

  it('a pendente não leva retirada nem chegada', async () => {
    // Act
    const proposta = await buscar({ situacao: 'pendente', codigoDeRetirada: '123456' })

    // Assert
    expect(proposta).not.toHaveProperty('codigoDeRetirada')
    expect(proposta).not.toHaveProperty('chegada')
    expect(proposta.necessidade).toEqual({
      descricao: 'Arroz para as refeições',
      falta: 50,
      unidade: 'kg',
    })
  })

  it('a devolvida leva o motivo e a quantidade aceita', async () => {
    // Act
    const proposta = await buscar({
      situacao: 'devolvida',
      motivoDaDevolucao: 'desistencia',
      quantidadeAceita: 20,
    })

    // Assert
    expect(proposta).toMatchObject({ motivoDaDevolucao: 'desistencia', quantidadeAceita: 20 })
  })

  it('SPEC-012 · antes da retirada, leva o endereço e o código de retirada', async () => {
    // Act
    const proposta = await buscar({ chegada: 'retirada', codigoDeRetirada: '123456' })

    // Assert
    expect(proposta).toMatchObject({
      chegada: 'retirada',
      enderecoDeRetirada: 'Rua do Doador, 10 · Centro · Fortaleza/CE',
      codigoDeRetirada: '123456',
    })
  })

  it('SPEC-012 · depois da retirada, só a data, sem o endereço', async () => {
    // Act
    const proposta = await buscar({
      chegada: 'retirada',
      codigoDeRetirada: '123456',
      retiradaEm: new Date('2026-12-09T11:00:00Z'),
    })

    // Assert
    expect(proposta.retiradaEm).toBe('2026-12-09T11:00:00.000Z')
    expect(proposta).not.toHaveProperty('enderecoDeRetirada')
  })

  it('SPEC-019 · sem forma escolhida e com os dados completos, a entrega fica oferecida', async () => {
    // Act
    const proposta = await buscar()

    // Assert
    expect(proposta).toMatchObject({ id: ID, situacao: 'aceita', produto: 'Arroz' })
    expect(proposta).not.toHaveProperty('semEntrega')
    expect(proposta).not.toHaveProperty('chegada')
  })

  it('ADR-008 · nada do doador chega à instituição além do endereço de retirada', async () => {
    // Act
    const proposta = await buscar({ chegada: 'retirada', codigoDeRetirada: '123456' })

    // Assert
    const texto = JSON.stringify(proposta)
    expect(texto).not.toContain('90000-0001')
    expect(texto).not.toContain('60000000')
    expect(texto).not.toContain('60020000')
  })

  it.each([
    [
      'refrigerado',
      { oferta: { ...encontrada().oferta, modo: 'retirada', itens: [{ refrigerado: true }] } },
    ],
    ['limite', { oferta: { ...encontrada().oferta, modo: 'retirada' } }],
    ['dados', { oferta: { ...encontrada().oferta, telefoneParaColeta: null } }],
  ])('SPEC-019 · diz o motivo de só haver a retirada (%s)', async (motivo, dados) => {
    // Act
    const proposta = await buscar(dados)

    // Assert
    expect(proposta.semEntrega).toBe(motivo)
  })

  it('SPEC-025 · a entrega leva o código, a situação, o valor e o histórico', async () => {
    // Act
    const proposta = await buscar({
      ...ENTREGA,
      situacaoDaEntrega: 'em-transito',
      situacoesDaEntrega: [{ situacao: 'recebido', em: new Date('2026-12-09T10:00:00Z') }],
      entregueEm: null,
    })

    // Assert
    expect(proposta.entrega).toEqual({
      codigo: 'ENT-7K2M',
      situacao: 'em-transito',
      valorEmCentavos: 1308,
      historico: [{ situacao: 'recebido', em: '2026-12-09T10:00:00.000Z' }],
    })
  })

  it('a entrega antiga, sem situação guardada, aparece como recebida e sem histórico', async () => {
    // Act
    const proposta = await buscar({ ...ENTREGA, entregueEm: new Date('2026-12-09T11:00:00Z') })

    // Assert
    expect(proposta.entrega).toEqual({
      codigo: 'ENT-7K2M',
      situacao: 'recebido',
      valorEmCentavos: 1308,
    })
    expect(proposta.entregueEm).toBe('2026-12-09T11:00:00.000Z')
  })

  it('SPEC-026 · a entrega sem entregador leva o prazo, a nova tentativa e a nova cotação', async () => {
    // Act
    const proposta = await buscar({
      ...ENTREGA,
      situacaoDaEntrega: 'sem-entregador',
      esperaAte: new Date('2026-12-10T12:00:00Z'),
      proximaTentativaEm: new Date('2026-12-09T12:30:00Z'),
      novaCotacaoEmCentavos: 1500,
    })

    // Assert
    expect(proposta.entrega?.falha).toEqual({
      validadeVencida: false,
      podeTrocar: true,
      esperaAte: '2026-12-10T12:00:00.000Z',
      proximaTentativaEm: '2026-12-09T12:30:00.000Z',
      novaCotacao: { valorEmCentavos: 1500, confirmadoEmCentavos: 1308 },
    })
  })

  it('ADR-027 · a nova cotação compara com o valor que a instituição confirmou', async () => {
    // Act
    const proposta = await buscar({
      ...ENTREGA,
      situacaoDaEntrega: 'cancelado',
      novaCotacaoEmCentavos: 1800,
      valorConfirmadoEmCentavos: 1500,
      referenciaEmEnvio: 'pedido-em-envio',
    })

    // Assert
    expect(proposta.entrega?.falha).toEqual({
      validadeVencida: false,
      podeTrocar: false,
      novaCotacao: { valorEmCentavos: 1800, confirmadoEmCentavos: 1500 },
    })
  })

  it('SPEC-025 · com a validade vencida, a falha não oferece troca nem nova tentativa', async () => {
    // Act
    const proposta = await buscar({
      ...ENTREGA,
      situacaoDaEntrega: 'cancelado',
      esperaAte: new Date('2026-12-10T12:00:00Z'),
      proximaTentativaEm: new Date('2026-12-09T12:30:00Z'),
      novaCotacaoEmCentavos: 1500,
      oferta: { ...encontrada().oferta, validade: new Date('2026-12-01T00:00:00Z') },
    })

    // Assert
    expect(proposta.entrega?.falha).toEqual({ validadeVencida: true, podeTrocar: false })
  })
})

describe('PropostasService · a decisão sobre o valor novo (SPEC-026)', () => {
  function aguardando(...respostas: unknown[]) {
    const montado = montar()
    montado.prisma.proposta.findFirst.mockReset()
    for (const resposta of respostas)
      montado.prisma.proposta.findFirst.mockResolvedValueOnce(resposta)
    const valorConfirmado = { create: vi.fn().mockResolvedValue({}) }
    Object.assign(montado.tx, { valorConfirmado })
    return { ...montado, valorConfirmado }
  }

  it('confirma o valor novo, que vira o teto, e registra a ação', async () => {
    // Arrange
    const { service, tx, valorConfirmado, registro } = aguardando({ id: ID }, { id: ID })

    // Act
    await service.confirmarValor(ID, 1500, INSTITUICAO, AGORA)

    // Assert
    expect(tx.proposta.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          valorConfirmadoEmCentavos: 1500,
          proximaTentativaEm: AGORA,
        }),
      }),
    )
    expect(valorConfirmado.create).toHaveBeenCalled()
    expect(registro.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ acao: 'proposta.valor_confirmado' }),
    )
  })

  it('recusa com 409 quando o valor mudou antes da confirmação', async () => {
    // Arrange
    const { service, tx, valorConfirmado } = aguardando({ id: ID }, { id: ID })
    tx.proposta.updateMany.mockResolvedValueOnce({ count: 0 })

    // Act
    const confirmacao = service.confirmarValor(ID, 1500, INSTITUICAO, AGORA)

    // Assert
    await expect(confirmacao).rejects.toMatchObject({ status: 409 })
    expect(valorConfirmado.create).not.toHaveBeenCalled()
  })

  it('responde 404 sem a proposta da instituição', async () => {
    // Arrange
    const { service } = aguardando(null)

    // Act
    const desistencia = service.desistir(ID, INSTITUICAO, AGORA)

    // Assert
    await expect(desistencia).rejects.toMatchObject({ status: 404 })
  })

  it('recusa com 409 quando não há valor novo a decidir', async () => {
    // Arrange
    const { service } = aguardando({ id: ID }, null)

    // Act
    const desistencia = service.desistir(ID, INSTITUICAO, AGORA)

    // Assert
    await expect(desistencia).rejects.toMatchObject({ status: 409 })
  })
})
