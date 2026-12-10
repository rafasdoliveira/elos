import {
  CotacaoVencida,
  EntregasIndisponivel,
  type ServicoDeEntregas,
} from '../../compartilhado/entregas/servico-de-entregas.js'
import type { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { AvisosDaEntregaService } from './avisos-da-entrega.service.js'
import { TentativasDeEntregaService } from './tentativas-de-entrega.service.js'

const AGORA = new Date('2026-12-09T12:00:00Z')
const DEZ_MINUTOS_DEPOIS = new Date('2026-12-09T12:10:00Z')
const EM_ENVIO = '9a3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

function queFalhou(dados: Record<string, unknown> = {}) {
  return {
    id: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
    telefoneDaEntrega: '(85) 90000-0002',
    valorConfirmadoEmCentavos: 1308,
    valorDaEntregaEmCentavos: 1200,
    referenciaEmEnvio: null,
    oferta: {
      modo: 'moto',
      telefoneParaColeta: '(85) 90000-0001',
      itens: [],
      doador: { endereco: 'Rua do Doador, 10', cep: '60000000' },
    },
    esperaAte: new Date('2026-12-09T14:00:00Z'),
    necessidade: {
      instituicao: {
        endereco: 'Rua da Instituição, 20',
        cep: '60020000',
        contaId: 'conta',
        conta: { email: 'instituicao@elos.test' },
      },
    },
    ...dados,
  }
}

function montar(propostas = [queFalhou()], valorEmCentavos = 1308) {
  const tx = {
    proposta: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    situacaoDaEntrega: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
  }
  const prisma = {
    proposta: {
      findMany: vi.fn().mockResolvedValue(propostas),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: vi.fn((gravar: (cliente: typeof tx) => Promise<void>) => gravar(tx)),
  }
  const registro = { registrarSemConta: vi.fn() }
  const entregas = {
    cotar: vi.fn().mockResolvedValue({ id: 'cotacao', veiculo: 'moto', valorEmCentavos }),
    pedir: vi.fn().mockResolvedValue({ codigo: 'ENT-NVVA', valorEmCentavos }),
  }
  const avisos = { novoValor: vi.fn().mockResolvedValue(undefined) }
  const service = new TentativasDeEntregaService(
    prisma as unknown as PrismaService,
    registro as unknown as RegistroDeAcoes,
    entregas as unknown as ServicoDeEntregas,
    avisos as unknown as AvisosDaEntregaService,
  )
  return { service, prisma, tx, registro, entregas }
}

describe('TentativasDeEntregaService', () => {
  it('CA-9 · o teto é o valor confirmado, mesmo que o último pedido tenha saído mais barato', async () => {
    // Arrange
    const { service, entregas } = montar()

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(entregas.pedir).toHaveBeenCalledTimes(1)
  })

  it('CA-9 · a cotação mais cara não vira pedido e adia a tentativa por 10 minutos', async () => {
    // Arrange
    const { service, entregas, prisma } = montar([queFalhou()], 1309)

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(entregas.pedir).not.toHaveBeenCalled()
    expect(prisma.proposta.updateMany.mock.calls[0][0].data).toEqual({
      novaCotacaoEmCentavos: 1309,
      proximaTentativaEm: DEZ_MINUTOS_DEPOIS,
    })
  })

  it('CA-10 · o serviço fora adia a tentativa sem soltar a referência já enviada', async () => {
    // Arrange
    const { service, entregas, prisma } = montar()
    entregas.pedir.mockRejectedValueOnce(new EntregasIndisponivel())

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(prisma.proposta.updateMany.mock.lastCall?.[0].data).toEqual({
      proximaTentativaEm: DEZ_MINUTOS_DEPOIS,
    })
  })

  it('CA-10 · a tentativa já enviada repete a mesma referência', async () => {
    // Arrange
    const { service, entregas } = montar([queFalhou({ referenciaEmEnvio: EM_ENVIO })])

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(entregas.pedir).toHaveBeenCalledWith(expect.objectContaining({ referencia: EM_ENVIO }))
  })

  it('CA-10 · a cotação vencida solta a referência: nenhum pedido foi feito', async () => {
    // Arrange
    const { service, entregas, prisma } = montar()
    entregas.pedir.mockRejectedValueOnce(new CotacaoVencida())

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(prisma.proposta.updateMany.mock.lastCall?.[0].data).toMatchObject({
      referenciaEmEnvio: null,
    })
  })

  it('CA-10 · a falha de uma entrega não impede as outras da rodada', async () => {
    // Arrange
    const { service, entregas } = montar([queFalhou(), queFalhou({ id: EM_ENVIO })])
    entregas.cotar.mockRejectedValueOnce(new EntregasIndisponivel())

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(entregas.pedir).toHaveBeenCalledTimes(1)
  })

  it('CA-15 · a entrega trocada pela retirada durante a cotação não é pedida', async () => {
    // Arrange
    const { service, entregas, prisma } = montar()
    prisma.proposta.updateMany.mockResolvedValueOnce({ count: 0 })

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(entregas.pedir).not.toHaveBeenCalled()
  })

  it('CA-18 · a nova tentativa vai ao log só com a ação', async () => {
    // Arrange
    const { service, registro } = montar()

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(registro.registrarSemConta.mock.calls).toEqual([['entrega.nova_tentativa']])
  })

  it('CA-18 · o valor acima do confirmado vai ao log só com a ação', async () => {
    // Arrange
    const { service, registro } = montar([queFalhou()], 1309)

    // Act
    await service.rodada(AGORA)

    // Assert
    expect(registro.registrarSemConta.mock.calls).toEqual([['entrega.acima_do_valor']])
  })
})
