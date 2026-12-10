import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { aviso, detalhe, erro, SESSAO } from '@/testes/dados'
import { renderizarRotas } from '@/testes/renderizar'

const CAMINHO = '/pedidos/ENT-K7Q2'

type Resposta = { status?: number; corpo?: unknown }

function abrir(pedido: Resposta[], extras: Record<string, Resposta[]> = {}) {
  const api = rotear({
    'GET /sessao': [SESSAO],
    'GET /pedidos/ENT-K7Q2': pedido,
    'GET /pedidos': [
      {
        corpo: {
          metricas: { emAndamento: 0, entregues: 0, comFalha: 0, avisosEsgotados: 0 },
          pedidos: [],
          temMais: false,
        },
      },
    ],
    ...extras,
  })
  renderizarRotas(rotas, CAMINHO)
  return api
}

function secao(nome: string) {
  return within(screen.getByRole('region', { name: nome }))
}

describe('pedido (SPEC-024)', () => {
  it('CA-13 · mostra a coleta e a entrega com endereço, CEP e contato, os itens e o histórico', async () => {
    // Act
    abrir([{ corpo: detalhe() }])

    // Assert
    expect(await screen.findByRole('heading', { name: 'ENT-K7Q2' })).toBeInTheDocument()
    expect(screen.getByText('Rua Exemplo das Flores, 120')).toBeInTheDocument()
    expect(screen.getByText('CEP 60110-000')).toBeInTheDocument()
    expect(screen.getByText('(85) 90000-0001')).toBeInTheDocument()
    expect(screen.getByText('Av. Exemplo, 455')).toBeInTheDocument()
    expect(screen.getByText('Itens: 8 volumes, 104 kg, 0,12 m³')).toBeInTheDocument()
    expect(secao('Histórico').getByText('Recebido · 10/12/2026, 12:05')).toBeInTheDocument()
  })

  it('CA-14 · depois da limpeza, os pontos mostram "Apagado 30 dias depois do fim do pedido."', async () => {
    // Act
    abrir([{ corpo: detalhe({ coleta: null, entrega: null, situacao: 'entregue' }) }])

    // Assert
    expect(await screen.findAllByText('Apagado 30 dias depois do fim do pedido.')).toHaveLength(2)
  })

  it('CA-15 · um código que não existe mostra "Pedido não encontrado." e o link de volta', async () => {
    // Act
    abrir([erro(404, 'Pedido não encontrado.')])

    // Assert
    expect(await screen.findByText('Pedido não encontrado.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar aos pedidos' })).toHaveAttribute('href', '/')
  })

  it('CA-16 · "Avançar situação" muda o pedido e a tela mostra a situação nova', async () => {
    // Arrange
    const api = abrir([{ corpo: detalhe() }], {
      'POST /pedidos/ENT-K7Q2/avanco': [{ corpo: detalhe({ situacao: 'entregador-designado' }) }],
    })
    const botao = await screen.findByRole('button', { name: 'Avançar situação' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(
      await screen.findByText('Entregador designado', { selector: 'strong' }),
    ).toBeInTheDocument()
    expect(chamadasA(api, 'POST /pedidos/ENT-K7Q2/avanco')).toBe(1)
  })

  it('CA-17 · "Simular sem entregador" leva o pedido a "Sem entregador"', async () => {
    // Arrange
    abrir([{ corpo: detalhe() }], {
      'POST /pedidos/ENT-K7Q2/sem-entregador': [{ corpo: detalhe({ situacao: 'sem-entregador' }) }],
    })
    const botao = await screen.findByRole('button', { name: 'Simular sem entregador' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(await screen.findByText('Sem entregador', { selector: 'strong' })).toBeInTheDocument()
  })

  it('CA-18 · "Simular cancelamento" abre o diálogo de confirmação', async () => {
    // Arrange
    abrir([{ corpo: detalhe({ situacao: 'entregador-designado' }) }])
    const botao = await screen.findByRole('button', { name: 'Simular cancelamento' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(
      within(await screen.findByRole('dialog')).getByText(
        'Cancelar o pedido ENT-K7Q2? O serviço de entregas será avisado do cancelamento pelo entregador.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-18 · confirmar no diálogo cancela o pedido pelo entregador', async () => {
    // Arrange
    const api = abrir([{ corpo: detalhe({ situacao: 'entregador-designado' }) }], {
      'POST /pedidos/ENT-K7Q2/cancelamento': [
        { corpo: detalhe({ situacao: 'cancelado', motivoDoCancelamento: 'entregador' }) },
      ],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Simular cancelamento' }))
    const dialogo = await screen.findByRole('dialog')

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar o pedido' }))

    // Assert
    expect(await screen.findByText('Cancelado', { selector: 'strong' })).toBeInTheDocument()
    expect(chamadasA(api, 'POST /pedidos/ENT-K7Q2/cancelamento')).toBe(1)
  })

  it('CA-18 · "Voltar" no diálogo não cancela', async () => {
    // Arrange
    const api = abrir([{ corpo: detalhe({ situacao: 'entregador-designado' }) }])
    fireEvent.click(await screen.findByRole('button', { name: 'Simular cancelamento' }))
    const dialogo = await screen.findByRole('dialog')

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Voltar' }))

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chamadasA(api, 'POST /pedidos/ENT-K7Q2/cancelamento')).toBe(0)
  })

  it.each([
    ['recebido', ['Avançar situação', 'Simular sem entregador']],
    ['entregador-designado', ['Avançar situação', 'Simular cancelamento']],
    ['coletado', ['Avançar situação']],
    ['a-caminho-da-entrega', ['Avançar situação']],
  ] as const)('CA-19 · em %s, mostra só os controles que valem', async (situacao, botoes) => {
    // Act
    abrir([{ corpo: detalhe({ situacao }) }])

    // Assert
    await screen.findByRole('heading', { name: 'ENT-K7Q2' })
    const nomes = secao('Controles da simulação')
      .getAllByRole('button')
      .map((botao) => botao.textContent)
    expect(nomes).toEqual(botoes)
  })

  it.each(['entregue', 'sem-entregador', 'cancelado'] as const)(
    'CA-19 · em %s, nenhum controle e "Este pedido já terminou."',
    async (situacao) => {
      // Act
      abrir([{ corpo: detalhe({ situacao }) }])

      // Assert
      expect(await screen.findByText('Este pedido já terminou.')).toBeInTheDocument()
      expect(secao('Controles da simulação').queryAllByRole('button')).toHaveLength(0)
    },
  )

  it('CA-20 · com o 409, relê o pedido e mostra a situação atual', async () => {
    // Arrange
    abrir([{ corpo: detalhe() }, { corpo: detalhe({ situacao: 'sem-entregador' }) }], {
      'POST /pedidos/ENT-K7Q2/avanco': [
        erro(409, 'A situação do pedido mudou. Atualize a página.'),
      ],
    })
    const botao = await screen.findByRole('button', { name: 'Avançar situação' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(await screen.findByText('Sem entregador', { selector: 'strong' })).toBeInTheDocument()
  })

  it('CA-20 · o 409 com o pedido já terminado mostra a mensagem e "Este pedido já terminou."', async () => {
    // Arrange
    abrir([{ corpo: detalhe() }, { corpo: detalhe({ situacao: 'entregue' }) }], {
      'POST /pedidos/ENT-K7Q2/avanco': [
        erro(409, 'A situação do pedido mudou. Atualize a página.'),
      ],
    })
    const botao = await screen.findByRole('button', { name: 'Avançar situação' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(await screen.findByText('Este pedido já terminou.')).toBeInTheDocument()
    expect(screen.getByText('A situação do pedido mudou. Atualize a página.')).toBeInTheDocument()
  })

  it('CA-20 · o 409 mostra "A situação do pedido mudou. Atualize a página."', async () => {
    // Arrange
    abrir([{ corpo: detalhe() }], {
      'POST /pedidos/ENT-K7Q2/avanco': [
        erro(409, 'A situação do pedido mudou. Atualize a página.'),
      ],
    })
    const botao = await screen.findByRole('button', { name: 'Avançar situação' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(
      await screen.findByText('A situação do pedido mudou. Atualize a página.'),
    ).toBeInTheDocument()
  })

  it('CA-21 · mostra cada aviso com o estado, a próxima tentativa e as tentativas', async () => {
    // Arrange
    const pendente = aviso({
      envio: 'pendente',
      proximaEm: '2026-12-10T15:08:00.000Z',
      tentativas: [{ numero: 1, em: '2026-12-10T15:07:00.000Z', status: null }],
    })

    // Act
    abrir([{ corpo: detalhe({ avisos: [pendente] }) }])

    // Assert
    const item = within(
      await screen.findByRole('listitem', { name: 'Aviso: Entregador designado' }),
    )
    expect(item.getByText('Pendente')).toBeInTheDocument()
    expect(item.getByText('Próxima tentativa: 10/12/2026, 12:08')).toBeInTheDocument()
    expect(item.getByText('Tentativa 1 · 10/12/2026, 12:07 · Sem resposta')).toBeInTheDocument()
  })

  it('CA-22 · "Reenviar" no aviso esgotado volta a pendente', async () => {
    // Arrange
    const api = abrir([{ corpo: detalhe({ avisos: [aviso({ envio: 'esgotado' })] }) }], {
      'POST /avisos/1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d/reenvio': [
        { corpo: detalhe({ avisos: [aviso({ envio: 'pendente' })] }) },
      ],
    })
    const botao = await screen.findByRole('button', { name: 'Reenviar' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(await screen.findByText('Pendente')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument()
    expect(chamadasA(api, 'POST /avisos/1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d/reenvio')).toBe(1)
  })

  it.each(['entregue', 'pendente'] as const)(
    'CA-23 · o aviso %s não tem "Reenviar"',
    async (envio) => {
      // Act
      abrir([{ corpo: detalhe({ avisos: [aviso({ envio })] }) }])

      // Assert
      await screen.findByRole('listitem', { name: 'Aviso: Entregador designado' })
      expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument()
    },
  )
})
