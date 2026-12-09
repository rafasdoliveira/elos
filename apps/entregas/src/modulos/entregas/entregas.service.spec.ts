import { pedidoDaEntrega } from '@elos/contratos'

import type { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { EntregasService } from './entregas.service.js'
import type { Simulador } from './simulador.js'

const REFERENCIA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const CORPO = {
  referencia: REFERENCIA,
  cotacao: '8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70',
  coleta: { endereco: 'Rua Exemplo das Flores, 120', cep: '60110-000', contato: '(85) 90000-0001' },
  entrega: { endereco: 'Av. Exemplo, 455', cep: '60115-150', contato: '(85) 90000-0002' },
  itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
}
const ENTREGA = {
  referencia: REFERENCIA,
  codigo: 'ENT-K7Q2',
  veiculo: 'moto',
  valorEmCentavos: 1308,
  situacao: 'recebido',
  situacaoEm: new Date('2026-12-10T12:00:00.000Z'),
  avisada: null,
  criadaEm: new Date(),
}

function montar(existente: unknown = null) {
  const prisma = {
    entrega: {
      findUnique: vi.fn().mockResolvedValue(existente),
      create: vi.fn().mockResolvedValue(ENTREGA),
    },
  }
  const simulador = {
    pedir: vi.fn().mockResolvedValue({
      id: 'ENT-K7Q2',
      referencia: REFERENCIA,
      veiculo: 'moto',
      distanciaEmKm: 5.8,
      valorEmCentavos: 1308,
      situacao: 'recebido',
      historico: [{ situacao: 'recebido', em: '2026-12-10T12:00:00.000Z' }],
    }),
  }
  const servico = new EntregasService(
    prisma as unknown as PrismaService,
    simulador as unknown as Simulador,
  )
  return { servico, prisma, simulador }
}

describe('EntregasService', () => {
  it('CA-6 · pede ao provedor e guarda a entrega com o código', async () => {
    // Arrange
    const { servico, prisma } = montar()

    // Act
    const entrega = await servico.pedir(CORPO)

    // Assert
    expect(entrega).toEqual({
      referencia: REFERENCIA,
      codigo: 'ENT-K7Q2',
      veiculo: 'moto',
      valorEmCentavos: 1308,
      situacao: 'recebido',
    })
    expect(prisma.entrega.create).toHaveBeenCalledOnce()
  })

  it('CA-11 · o pedido ao provedor leva só endereço, CEP e telefone de cada ponta, e os itens', async () => {
    // Arrange
    const { servico, simulador } = montar()

    // Act
    await servico.pedir(CORPO)

    // Assert
    const enviado = simulador.pedir.mock.calls[0]?.[0] as Record<string, unknown>
    expect(Object.keys(enviado).sort()).toEqual([
      'coleta',
      'cotacao',
      'entrega',
      'itens',
      'referencia',
    ])
    expect(Object.keys(enviado.coleta as object).sort()).toEqual(['cep', 'contato', 'endereco'])
    expect(Object.keys(enviado.entrega as object).sort()).toEqual(['cep', 'contato', 'endereco'])
  })

  it('CA-11 · o contrato recusa nome, CNPJ ou qualquer campo a mais', () => {
    // Act
    const lido = pedidoDaEntrega.safeParse({
      ...CORPO,
      coleta: { ...CORPO.coleta, razaoSocial: 'Padaria Exemplo', cnpj: '11222333000181' },
    })

    // Assert
    expect(lido.success).toBe(false)
  })

  it('pedir de novo a mesma referência devolve a entrega guardada, sem outro pedido', async () => {
    // Arrange
    const { servico, simulador } = montar(ENTREGA)

    // Act
    const entrega = await servico.pedir(CORPO)

    // Assert
    expect(entrega.codigo).toBe('ENT-K7Q2')
    expect(simulador.pedir).not.toHaveBeenCalled()
  })
})
