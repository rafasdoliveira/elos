import { fireEvent, screen } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const SEM_SESSAO = { status: 401, corpo: { status: 401, mensagem: 'Entre.', traceId: TRACE_ID } }

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

describe('confirmação do e-mail (/confirmar-email)', () => {
  it('CA-16 · com o link válido, envia o token e mostra "E-mail confirmado."', async () => {
    // Arrange
    const adaptador = rotear({ 'POST /auth/confirmar-email': [{ status: 204 }] })

    // Act
    renderizarRotas(rotas, '/confirmar-email?token=token-do-link')

    // Assert
    expect(await screen.findByText('E-mail confirmado.')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Seu cadastro segue para a análise da equipe do Elos. Você recebe a resposta por e-mail.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar')
    expect(JSON.parse(String(adaptador.mock.calls[0]?.[0].data))).toEqual({
      token: 'token-do-link',
    })
  })

  it('CA-17 · com o link vencido ou usado, mostra a mensagem, o campo e o botão de reenvio', async () => {
    // Arrange
    rotear({
      'POST /auth/confirmar-email': [erro(400, 'Este link expirou ou já foi usado.')],
    })

    // Act
    renderizarRotas(rotas, '/confirmar-email?token=token-vencido')

    // Assert
    expect(await screen.findByText('Este link expirou ou já foi usado.')).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reenviar link' })).toBeInTheDocument()
  })

  it('CA-17 · sem token no endereço, mostra a mesma mensagem sem chamar a api', async () => {
    // Arrange
    const adaptador = rotear({})

    // Act
    renderizarRotas(rotas, '/confirmar-email')

    // Assert
    expect(await screen.findByText('Este link expirou ou já foi usado.')).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/confirmar-email')).toBe(0)
  })

  it('CA-16 · no StrictMode, envia o token uma vez só', async () => {
    // Arrange
    const adaptador = rotear({ 'POST /auth/confirmar-email': [{ status: 204 }] })

    // Act
    renderizarRotas(rotas, '/confirmar-email?token=token-do-link', { estrito: true })

    // Assert
    expect(await screen.findByText('E-mail confirmado.')).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/confirmar-email')).toBe(1)
  })

  it('CA-18 · o reenvio mostra a mesma mensagem, exista ou não o cadastro', async () => {
    // Arrange
    rotear({
      'POST /auth/confirmar-email': [erro(400, 'Este link expirou ou já foi usado.')],
      'POST /auth/reenviar-confirmacao': [{ status: 202 }],
    })
    renderizarRotas(rotas, '/confirmar-email?token=token-vencido')
    await screen.findByRole('button', { name: 'Reenviar link' })
    preencher('E-mail', 'maria@exemplo.com')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar link' }))

    // Assert
    expect(
      await screen.findByText(
        'Se este e-mail tiver um cadastro esperando confirmação, enviamos um novo link. Ele vale por 24 horas.',
      ),
    ).toBeInTheDocument()
  })
})

describe('recuperar a senha (/recuperar-senha)', () => {
  it('CA-19 · envia o e-mail e mostra a mensagem que não diz se a conta existe', async () => {
    // Arrange
    const adaptador = rotear({ 'POST /auth/recuperar-senha': [{ status: 202 }] })
    renderizarRotas(rotas, '/recuperar-senha')
    preencher('E-mail', 'maria@exemplo.com')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(
      await screen.findByText(
        'Se este e-mail tiver conta no Elos, enviamos um link para criar uma nova senha. O link vale por 1 hora.',
      ),
    ).toBeInTheDocument()
    expect(JSON.parse(String(adaptador.mock.calls[0]?.[0].data))).toEqual({
      email: 'maria@exemplo.com',
    })
  })

  it('CA-24 · mostra a mensagem do limite de pedidos', async () => {
    // Arrange
    rotear({
      'POST /auth/recuperar-senha': [
        erro(429, 'Muitas tentativas. Tente de novo em alguns minutos.'),
      ],
    })
    renderizarRotas(rotas, '/recuperar-senha')
    preencher('E-mail', 'maria@exemplo.com')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Assert
    expect(
      await screen.findByText('Muitas tentativas. Tente de novo em alguns minutos.'),
    ).toBeInTheDocument()
  })
})

describe('definir a nova senha (/nova-senha)', () => {
  function preencherSenhas(senha: string, confirmacao: string) {
    preencher('Nova senha', senha)
    preencher('Confirme a nova senha', confirmacao)
  }

  it('CA-20 · grava a senha nova e leva a /entrar com "Senha alterada. Entre com a nova senha."', async () => {
    // Arrange
    const adaptador = rotear({
      'POST /auth/nova-senha': [{ status: 204 }],
      'GET /auth/sessao': [SEM_SESSAO],
      'POST /auth/renovar': [SEM_SESSAO],
    })
    renderizarRotas(rotas, '/nova-senha?token=token-do-link')
    preencherSenhas('outra-senha-longa', 'outra-senha-longa')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))

    // Assert
    expect(await screen.findByText('Senha alterada. Entre com a nova senha.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(JSON.parse(String(adaptador.mock.calls[0]?.[0].data))).toEqual({
      token: 'token-do-link',
      senha: 'outra-senha-longa',
    })
  })

  it('CA-21 · com o link vencido ou usado, mostra a mensagem e o link "Recuperar senha"', async () => {
    // Arrange
    rotear({
      'POST /auth/nova-senha': [erro(400, 'Este link expirou ou já foi usado. Peça um novo.')],
    })
    renderizarRotas(rotas, '/nova-senha?token=token-vencido')
    preencherSenhas('outra-senha-longa', 'outra-senha-longa')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))

    // Assert
    expect(
      await screen.findByText('Este link expirou ou já foi usado. Peça um novo.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Recuperar senha' })).toHaveAttribute(
      'href',
      '/recuperar-senha',
    )
  })

  it('CA-21 · sem token no endereço, mostra a mensagem e o link sem chamar a api', async () => {
    // Arrange
    const adaptador = rotear({})

    // Act
    renderizarRotas(rotas, '/nova-senha')

    // Assert
    expect(
      await screen.findByText('Este link expirou ou já foi usado. Peça um novo.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Recuperar senha' })).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/nova-senha')).toBe(0)
  })

  it('CA-17 · com o token fora do formato, mostra a mensagem do link sem chamar a api', async () => {
    // Arrange
    const adaptador = rotear({})

    // Act
    renderizarRotas(rotas, `/confirmar-email?token=${'a'.repeat(129)}`)

    // Assert
    expect(await screen.findByText('Este link expirou ou já foi usado.')).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/confirmar-email')).toBe(0)
  })

  it('CA-22 · recusa a senha com menos de 10 caracteres sem enviar', async () => {
    // Arrange
    const adaptador = rotear({})
    renderizarRotas(rotas, '/nova-senha?token=token-do-link')
    preencherSenhas('curta', 'curta')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))

    // Assert
    expect(
      await screen.findByText('A senha precisa ter pelo menos 10 caracteres.'),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/nova-senha')).toBe(0)
  })

  it('CA-22 · recusa a confirmação diferente com "As senhas não são iguais."', async () => {
    // Arrange
    const adaptador = rotear({})
    renderizarRotas(rotas, '/nova-senha?token=token-do-link')
    preencherSenhas('outra-senha-longa', 'outra-senha-diferente')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))

    // Assert
    expect(await screen.findByText('As senhas não são iguais.')).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/nova-senha')).toBe(0)
  })
})
