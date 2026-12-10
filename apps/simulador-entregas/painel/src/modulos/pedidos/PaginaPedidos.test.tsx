import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { rotear } from '@/testes/api-falsa'
import { lista, pedidoNaLista, SESSAO } from '@/testes/dados'
import { renderizarRotas } from '@/testes/renderizar'

describe('lista de pedidos (SPEC-024)', () => {
  it('CA-9 · mostra o código, a situação, o veículo, o valor e os momentos, no fuso de Fortaleza', async () => {
    // Arrange
    rotear({ 'GET /sessao': [SESSAO], 'GET /pedidos': [{ corpo: lista() }] })

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    const linha = (await screen.findByRole('link', { name: 'ENT-K7Q2' })).closest('tr')!
    const celulas = within(linha)
      .getAllByRole('cell')
      .map((celula) => celula.textContent)
    expect(celulas.map((texto) => texto?.replace(/\s/g, ' '))).toEqual([
      'ENT-K7Q2',
      'Recebido',
      'Carro',
      'R$ 19,83',
      '10/12/2026, 12:05',
      '10/12/2026, 12:07',
    ])
  })

  it('CA-10 · os cartões mostram as quatro contagens', async () => {
    // Arrange
    const metricas = { emAndamento: 3, entregues: 7, comFalha: 2, avisosEsgotados: 1 }
    rotear({ 'GET /sessao': [SESSAO], 'GET /pedidos': [{ corpo: lista({ metricas }) }] })

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    expect(await screen.findByLabelText('Em andamento')).toHaveTextContent('3')
    expect(screen.getByLabelText('Entregues')).toHaveTextContent('7')
    expect(screen.getByLabelText('Com falha')).toHaveTextContent('2')
    expect(screen.getByLabelText('Avisos esgotados')).toHaveTextContent('1')
  })

  it('CA-11 · "Mostrar mais" traz a página seguinte e some quando não há mais', async () => {
    // Arrange
    const api = rotear({
      'GET /sessao': [SESSAO],
      'GET /pedidos': [{ corpo: lista({ temMais: true }) }],
      'GET /pedidos?pular=50': [
        { corpo: lista({ pedidos: [pedidoNaLista({ id: 'ENT-AB23' })], temMais: false }) },
      ],
    })
    renderizarRotas(rotas, '/')
    const botao = await screen.findByRole('button', { name: 'Mostrar mais' })

    // Act
    fireEvent.click(botao)

    // Assert
    expect(await screen.findByRole('link', { name: 'ENT-AB23' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ENT-K7Q2' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument()
    expect(api).toHaveBeenCalledTimes(3)
  })

  it('CA-11 · o pedido que volta na página seguinte aparece uma vez só', async () => {
    // Arrange
    rotear({
      'GET /sessao': [SESSAO],
      'GET /pedidos': [{ corpo: lista({ temMais: true }) }],
      'GET /pedidos?pular=50': [
        {
          corpo: lista({
            pedidos: [pedidoNaLista(), pedidoNaLista({ id: 'ENT-AB23' })],
            temMais: false,
          }),
        },
      ],
    })
    renderizarRotas(rotas, '/')
    const botao = await screen.findByRole('button', { name: 'Mostrar mais' })

    // Act
    fireEvent.click(botao)

    // Assert
    await screen.findByRole('link', { name: 'ENT-AB23' })
    expect(screen.getAllByRole('link', { name: 'ENT-K7Q2' })).toHaveLength(1)
  })

  it('CA-12 · sem pedidos, mostra "Nenhum pedido recebido ainda." e os cartões com 0', async () => {
    // Arrange
    const metricas = { emAndamento: 0, entregues: 0, comFalha: 0, avisosEsgotados: 0 }
    rotear({
      'GET /sessao': [SESSAO],
      'GET /pedidos': [{ corpo: lista({ metricas, pedidos: [] }) }],
    })

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    expect(await screen.findByText('Nenhum pedido recebido ainda.')).toBeInTheDocument()
    expect(screen.getByLabelText('Em andamento')).toHaveTextContent('0')
  })
})
