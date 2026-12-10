import { fireEvent, screen } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { erro, lista, SESSAO } from '@/testes/dados'
import { renderizarRotas } from '@/testes/renderizar'

function preencherEEntrar(usuario = 'operador', senha = 'senha-de-teste') {
  fireEvent.change(screen.getByLabelText('Usuário'), { target: { value: usuario } })
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: senha } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('entrar e sair do painel (SPEC-024)', () => {
  it('CA-1 · com o usuário e a senha, o painel abre na lista de pedidos', async () => {
    // Arrange
    rotear({
      'POST /sessao': [SESSAO],
      'GET /sessao': [SESSAO],
      'GET /pedidos': [{ corpo: lista() }],
    })
    renderizarRotas(rotas, '/entrar')

    // Act
    preencherEEntrar()

    // Assert
    expect(await screen.findByRole('heading', { name: 'Pedidos' })).toBeInTheDocument()
  })

  async function recusar(status: number, mensagem: string) {
    rotear({ 'POST /sessao': [erro(status, mensagem)] })
    const { roteador } = renderizarRotas(rotas, '/entrar')
    preencherEEntrar()
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
    return roteador
  }

  it('CA-2 · a senha ou o usuário errado mostra "Usuário ou senha incorretos." e fica no login', async () => {
    // Act
    const roteador = await recusar(401, 'Usuário ou senha incorretos.')

    // Assert
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('CA-3 · o limite de tentativas mostra a mensagem e fica no login', async () => {
    // Act
    const roteador = await recusar(429, 'Muitas tentativas. Tente de novo em alguns minutos.')

    // Assert
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('CA-5 · sem sessão, o painel leva à tela de login', async () => {
    // Arrange
    rotear({ 'GET /sessao': [erro(401, 'Entre de novo para continuar.')] })

    // Act
    const { roteador } = renderizarRotas(rotas, '/pedidos/ENT-K7Q2')

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('CA-5 · a sessão que vence durante o uso leva à tela de login', async () => {
    // Arrange
    rotear({
      'GET /sessao': [SESSAO],
      'GET /pedidos': [erro(401, 'Entre de novo para continuar.')],
    })

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('o simulador fora do ar mostra a mensagem, sem levar ao login', async () => {
    // Arrange
    rotear({ 'GET /sessao': [erro(503, 'Serviço indisponível. Tente de novo em instantes.')] })

    // Act
    const { roteador } = renderizarRotas(rotas, '/')

    // Assert
    expect(
      await screen.findByText('Serviço indisponível. Tente de novo em instantes.'),
    ).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/')
  })

  it('CA-6 · sair apaga a sessão e volta ao login', async () => {
    // Arrange
    const api = rotear({
      'GET /sessao': [SESSAO],
      'GET /pedidos': [{ corpo: lista() }],
      'DELETE /sessao': [{ status: 204 }],
    })
    renderizarRotas(rotas, '/')
    const sair = await screen.findByRole('button', { name: 'Sair' })

    // Act
    fireEvent.click(sair)

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(chamadasA(api, 'DELETE /sessao')).toBe(1)
  })
})
