import { screen } from '@testing-library/react'
import type { RouteObject } from 'react-router'

import { ErroDaApi } from '@/compartilhado/api'
import { ErroNaPagina } from '@/compartilhado/paginas/ErroNaPagina'
import { responder } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

import { rotas } from './rotas'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'

function rotaQueFalha(erro: unknown): RouteObject[] {
  return [
    {
      path: '/',
      errorElement: <ErroNaPagina />,
      loader: () => {
        throw erro
      },
    },
  ]
}

describe('rotas', () => {
  it('mostra a situação da api no endereço /situacao', async () => {
    // Arrange
    responder({ corpo: { situacao: 'ok', banco: 'ok', versao: 'desenvolvimento' } })

    // Act
    renderizarRotas(rotas, '/situacao')

    // Assert
    expect(await screen.findByText('Serviço no ar')).toBeInTheDocument()
  })

  it('mostra a página de não encontrado num endereço que não existe', async () => {
    // Act
    renderizarRotas(rotas, '/endereco-que-nao-existe')

    // Assert
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para o início' })).toHaveAttribute('href', '/')
  })
})

describe('ErroNaPagina', () => {
  it('mostra o código para o suporte quando a página falha por erro da api', async () => {
    // Arrange
    const rotasDoTeste = rotaQueFalha(new ErroDaApi(500, 'Erro interno.', TRACE_ID))

    // Act
    renderizarRotas(rotasDoTeste)

    // Assert
    expect(await screen.findByText('Algo deu errado')).toBeInTheDocument()
    expect(screen.getByText(`Código para o suporte: ${TRACE_ID}`)).toBeInTheDocument()
  })

  it('não mostra o erro cru quando a página falha por outro motivo', async () => {
    // Arrange
    const rotasDoTeste = rotaQueFalha(new Error('Cannot read properties of undefined'))

    // Act
    renderizarRotas(rotasDoTeste)

    // Assert
    expect(await screen.findByText('Algo deu errado')).toBeInTheDocument()
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Código para o suporte/)).not.toBeInTheDocument()
  })

  it('mostra a página de não encontrado quando a rota responde 404', async () => {
    // Arrange
    const rotasDoTeste = rotaQueFalha(new Response('', { status: 404 }))

    // Act
    renderizarRotas(rotasDoTeste)

    // Assert
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
  })
})
