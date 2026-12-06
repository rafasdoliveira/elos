import { render, screen } from '@testing-library/react'

import { SituacaoDaApi } from './SituacaoDaApi'

function responder(corpo: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(corpo), { status }))),
  )
}

describe('SituacaoDaApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('mostra o serviço no ar quando a api e o banco respondem', async () => {
    // Arrange
    responder({ situacao: 'ok', banco: 'ok', versao: 'desenvolvimento' })

    // Act
    render(<SituacaoDaApi />)

    // Assert
    expect(await screen.findByText('Serviço no ar')).toBeInTheDocument()
  })

  it('avisa quando o banco está fora', async () => {
    // Arrange
    responder({ situacao: 'ok', banco: 'indisponivel', versao: 'desenvolvimento' })

    // Act
    render(<SituacaoDaApi />)

    // Assert
    expect(
      await screen.findByText('Serviço no ar, sem acesso ao banco de dados'),
    ).toBeInTheDocument()
  })

  it('mostra o serviço fora do ar quando a resposta foge do contrato', async () => {
    // Arrange
    responder({ situacao: 'talvez' })

    // Act
    render(<SituacaoDaApi />)

    // Assert
    expect(await screen.findByText('Serviço fora do ar')).toBeInTheDocument()
  })

  it('mostra o código para o suporte quando a api responde com erro', async () => {
    // Arrange
    responder(
      { status: 500, mensagem: 'Erro interno.', traceId: '4bf92f3577b34da6a3ce929d0e0e4736' },
      500,
    )

    // Act
    render(<SituacaoDaApi />)

    // Assert
    expect(
      await screen.findByText('Código para o suporte: 4bf92f3577b34da6a3ce929d0e0e4736'),
    ).toBeInTheDocument()
  })
})
