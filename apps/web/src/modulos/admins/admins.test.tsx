import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const EU = '0f1e2d3c-4b5a-4968-8776-655443322110'
const OUTRO = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const ADMIN = { corpo: { perfil: 'admin' } }
const LISTA = 'GET /admins'
const CONVITE = 'POST /admins/convites'
const ACEITE = 'POST /auth/aceitar-convite'
const CONVITE_INVALIDO = 'Este convite expirou ou já foi usado. Peça um novo a quem convidou você.'

const ADMINISTRADORES = [
  { id: EU, email: 'eu@exemplo.org', situacao: 'ativo', voce: true },
  { id: OUTRO, email: 'outro@exemplo.org', situacao: 'ativo', voce: false },
  {
    id: '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
    email: 'antigo@exemplo.org',
    situacao: 'desativado',
    voce: false,
  },
  {
    id: '3c4d5e6f-7a8b-4c9d-8e1f-2a3b4c5d6e7f',
    email: 'convidada@exemplo.org',
    situacao: 'convite-pendente',
    voce: false,
  },
]

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

async function abrirAdministradores(extras = {}, depois?: unknown[]) {
  const listas = [{ corpo: ADMINISTRADORES }, ...(depois ? [{ corpo: depois }] : [])]
  const adaptador = rotear({ 'GET /auth/sessao': [ADMIN], [LISTA]: listas, ...extras })
  renderizarRotas(rotas, '/admin/administradores')
  await screen.findByText('eu@exemplo.org (você)')
  return adaptador
}

function convidar(email: string) {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar convite' }))
}

function linhaDe(email: string): HTMLElement {
  // O diálogo de desativação também cita o e-mail: só vale o que está numa linha da lista
  const linha = screen
    .getAllByText(email, { exact: false })
    .map((elemento) => elemento.closest('li'))
    .find((li) => li !== null)
  if (!linha) throw new Error(`Sem linha para ${email}`)
  return linha
}

async function abrirOConvite(extras = {}, endereco = '/convite?token=token-do-link') {
  const adaptador = rotear({ 'GET /auth/sessao': [{ status: 401 }], ...extras })
  renderizarRotas(rotas, endereco)
  await screen.findByRole('heading', { name: 'Definir senha' })
  return adaptador
}

function preencherSenhas(senha: string, confirmacao = senha) {
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: senha } })
  fireEvent.change(screen.getByLabelText('Confirme a senha'), { target: { value: confirmacao } })
  fireEvent.click(screen.getByRole('button', { name: 'Criar acesso' }))
}

describe('Administradores', () => {
  it('CA-1 · o botão "Administradores" da fila leva à tela, com o campo e o botão do convite', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [] }],
      [LISTA]: [{ corpo: [] }],
    })
    renderizarRotas(rotas, '/admin')

    // Act
    fireEvent.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Administradores' }),
    )

    // Assert
    expect(await screen.findByRole('heading', { name: 'Administradores' })).toBeInTheDocument()
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar convite' })).toBeInTheDocument()
  })

  it('CA-2 · envia o convite, mostra "Convite enviado." e o e-mail como "Convite pendente"', async () => {
    // Arrange
    const novo = {
      id: '4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a',
      email: 'nova@exemplo.org',
      situacao: 'convite-pendente',
      voce: false,
    }
    const adaptador = await abrirAdministradores({ [CONVITE]: [{ status: 201, corpo: novo }] }, [
      ...ADMINISTRADORES,
      novo,
    ])

    // Act
    convidar('nova@exemplo.org')

    // Assert
    expect(await screen.findByText('Convite enviado.')).toBeInTheDocument()
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({ email: 'nova@exemplo.org' })
    await screen.findByText('nova@exemplo.org')
    expect(within(linhaDe('nova@exemplo.org')).getByText('Convite pendente')).toBeInTheDocument()
  })

  it('CA-3 · o e-mail que já tem conta mostra a recusa da api', async () => {
    // Arrange
    await abrirAdministradores({ [CONVITE]: [erro(409, 'Este e-mail já tem conta no Elos.')] })

    // Act
    convidar('existente@exemplo.org')

    // Assert
    expect(await screen.findByText('Este e-mail já tem conta no Elos.')).toBeInTheDocument()
  })

  it.each([
    ['', 'Campo obrigatório.'],
    ['nova-admin.exemplo', 'Informe um e-mail válido.'],
  ])('CA-5 · com "%s", mostra "%s" e não envia nada', async (email, mensagem) => {
    // Arrange
    const adaptador = await abrirAdministradores()

    // Act
    convidar(email)

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
    expect(chamadasA(adaptador, CONVITE)).toBe(0)
  })

  it('CA-10 · mostra cada e-mail com a situação, e a própria conta com "(você)"', async () => {
    // Act
    await abrirAdministradores()

    // Assert
    expect(within(linhaDe('eu@exemplo.org')).getByText('Ativo')).toBeInTheDocument()
    expect(within(linhaDe('outro@exemplo.org')).getByText('Ativo')).toBeInTheDocument()
    expect(within(linhaDe('antigo@exemplo.org')).getByText('Desativado')).toBeInTheDocument()
    expect(
      within(linhaDe('convidada@exemplo.org')).getByText('Convite pendente'),
    ).toBeInTheDocument()
  })

  it('CA-11 · desativar pede confirmação e a lista mostra "Desativado"', async () => {
    // Arrange
    const desativacao = `POST /admins/${OUTRO}/desativacao`
    const depois = ADMINISTRADORES.map((admin) =>
      admin.id === OUTRO ? { ...admin, situacao: 'desativado' } : admin,
    )
    const adaptador = await abrirAdministradores({ [desativacao]: [{ status: 204 }] }, depois)
    fireEvent.click(within(linhaDe('outro@exemplo.org')).getByRole('button', { name: 'Desativar' }))

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar administrador' }))

    // Assert
    expect(await within(linhaDe('outro@exemplo.org')).findByText('Desativado')).toBeInTheDocument()
    expect(chamadasA(adaptador, desativacao)).toBe(1)
  })

  it('CA-14 · a própria conta não tem o botão "Desativar"', async () => {
    // Act
    await abrirAdministradores()

    // Assert
    expect(
      within(linhaDe('eu@exemplo.org')).queryByRole('button', { name: 'Desativar' }),
    ).toBeNull()
    expect(
      within(linhaDe('antigo@exemplo.org')).queryByRole('button', { name: 'Desativar' }),
    ).toBeNull()
  })
})

describe('Definir senha pelo convite', () => {
  it('CA-6 · cria o acesso e leva a /entrar com o aviso', async () => {
    // Arrange
    const adaptador = await abrirOConvite({ [ACEITE]: [{ status: 204 }] })

    // Act
    preencherSenhas('senha-nova-do-admin')

    // Assert
    expect(
      await screen.findByText('Acesso criado. Entre com o seu e-mail e a senha.'),
    ).toBeInTheDocument()
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({
      token: 'token-do-link',
      senha: 'senha-nova-do-admin',
    })
  })

  it('CA-7 · o convite vencido ou usado mostra a recusa', async () => {
    // Arrange
    await abrirOConvite({ [ACEITE]: [erro(400, CONVITE_INVALIDO)] })

    // Act
    preencherSenhas('senha-nova-do-admin')

    // Assert
    expect(await screen.findByText(CONVITE_INVALIDO)).toBeInTheDocument()
  })

  it('CA-7 · sem token no endereço, mostra a recusa sem chamar a api', async () => {
    // Act
    const adaptador = await abrirOConvite({}, '/convite')

    // Assert
    expect(screen.getByText(CONVITE_INVALIDO)).toBeInTheDocument()
    expect(chamadasA(adaptador, ACEITE)).toBe(0)
  })

  it.each([
    ['curta', 'curta', 'A senha precisa ter pelo menos 10 caracteres.'],
    ['senha-nova-do-admin', 'senha-diferente-1', 'As senhas não conferem.'],
  ])(
    'CA-8 · com "%s" e "%s", mostra "%s" e não envia nada',
    async (senha, confirmacao, mensagem) => {
      // Arrange
      const adaptador = await abrirOConvite({ [ACEITE]: [{ status: 204 }] })

      // Act
      preencherSenhas(senha, confirmacao)

      // Assert
      expect(await screen.findByText(mensagem)).toBeInTheDocument()
      expect(chamadasA(adaptador, ACEITE)).toBe(0)
    },
  )

  it('CA-9 · o limite de tentativas mostra "Muitas tentativas..."', async () => {
    // Arrange
    await abrirOConvite({
      [ACEITE]: [erro(429, 'Muitas tentativas. Tente de novo em alguns minutos.')],
    })

    // Act
    preencherSenhas('senha-nova-do-admin')

    // Assert
    expect(
      await screen.findByText('Muitas tentativas. Tente de novo em alguns minutos.'),
    ).toBeInTheDocument()
  })
})
