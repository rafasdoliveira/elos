import { screen } from '@testing-library/react'

import { responder } from '@/testes/api-falsa'
import { renderizar } from '@/testes/renderizar'

import { SituacaoDaApi } from './SituacaoDaApi'

describe('SituacaoDaApi', () => {
  it('mostra o serviço no ar quando a api e o banco respondem', async () => {
    // Arrange
    responder({ corpo: { situacao: 'ok', banco: 'ok', versao: 'desenvolvimento' } })

    // Act
    renderizar(<SituacaoDaApi />)

    // Assert
    expect(await screen.findByText('Serviço no ar')).toBeInTheDocument()
  })

  it('avisa quando o banco está fora', async () => {
    // Arrange
    responder({ corpo: { situacao: 'ok', banco: 'indisponivel', versao: 'desenvolvimento' } })

    // Act
    renderizar(<SituacaoDaApi />)

    // Assert
    expect(
      await screen.findByText('Serviço no ar, sem acesso ao banco de dados'),
    ).toBeInTheDocument()
  })

  it('mostra o serviço fora do ar quando a resposta foge do contrato', async () => {
    // Arrange
    responder({ corpo: { situacao: 'talvez' } })

    // Act
    renderizar(<SituacaoDaApi />)

    // Assert
    expect(await screen.findByText('Serviço fora do ar')).toBeInTheDocument()
  })

  it('mostra o código para o suporte quando a api responde com erro', async () => {
    // Arrange
    responder({
      status: 500,
      corpo: {
        status: 500,
        mensagem: 'Erro interno.',
        traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      },
    })

    // Act
    renderizar(<SituacaoDaApi />)

    // Assert
    expect(
      await screen.findByText('Código para o suporte: 4bf92f3577b34da6a3ce929d0e0e4736'),
    ).toBeInTheDocument()
  })

  it('mostra o serviço fora do ar quando a nova consulta falha depois de uma resposta boa', async () => {
    // Arrange
    responder(
      { corpo: { situacao: 'ok', banco: 'ok', versao: 'desenvolvimento' } },
      { status: 503 },
    )
    const { clienteDeConsultas } = renderizar(<SituacaoDaApi />)
    await screen.findByText('Serviço no ar')

    // Act
    await clienteDeConsultas.refetchQueries()

    // Assert
    expect(await screen.findByText('Serviço fora do ar')).toBeInTheDocument()
  })
})
