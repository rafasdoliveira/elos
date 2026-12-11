import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const SEM_SESSAO = {
  status: 401,
  corpo: {
    status: 401,
    mensagem: 'Entre para continuar.',
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
  },
}

function proposta(id: string, situacao: string) {
  return {
    id,
    produto: 'Pão francês',
    categoria: 'alimentos',
    situacao,
    prazo: '2026-12-09T20:00:00.000Z',
  }
}

function telaEstreita() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta) =>
      ({
        matches: consulta.includes('max-width'),
        media: consulta,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  )
}

async function menuDe(perfil: string, caminho: string, extras = {}) {
  rotear({ 'GET /auth/sessao': [{ corpo: { perfil } }], ...extras })
  renderizarRotas(rotas, caminho)
  return within(await screen.findByRole('navigation', { name: 'Menu' }))
}

describe('Barra lateral por perfil (#178)', () => {
  it('a instituição vê os itens dela, com o painel marcado no painel', async () => {
    // Act
    const menu = await menuDe('instituicao', '/instituicao')

    // Assert
    const nomes = menu.getAllByRole('link').map((link) => link.textContent)
    expect(nomes).toEqual(['Painel', 'Necessidades', 'Propostas'])
    expect(menu.getByRole('link', { name: 'Painel' })).toHaveAttribute('aria-current', 'page')
  })

  it('marca o item da área aberta, também nas páginas abaixo dele', async () => {
    // Act
    const menu = await menuDe('instituicao', '/instituicao/necessidades/nova')

    // Assert
    expect(menu.getByRole('link', { name: 'Necessidades' })).toHaveAttribute('aria-current', 'page')
    expect(menu.getByRole('link', { name: 'Painel' })).not.toHaveAttribute('aria-current')
  })

  it('o item "Propostas" mostra quantas aguardam resposta', async () => {
    // Arrange
    const lista = [
      proposta('7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f', 'pendente'),
      proposta('8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70', 'pendente'),
      proposta('9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081', 'aceita'),
    ]

    // Act
    const menu = await menuDe('instituicao', '/instituicao', {
      'GET /propostas': [{ corpo: lista }],
    })

    // Assert
    expect(await menu.findByLabelText('2 aguardando resposta')).toHaveTextContent('2')
  })

  it('o doador vê só os itens dele', async () => {
    // Act
    const menu = await menuDe('empresa', '/doador', { 'GET /ofertas': [{ corpo: [] }] })

    // Assert
    const nomes = menu.getAllByRole('link').map((link) => link.textContent)
    expect(nomes).toEqual(['Painel', 'Nova oferta', 'Entregas e retiradas'])
  })

  it('CA-3 (SPEC-028) · o item "Entregas e retiradas" do doador leva a /doador/entregas', async () => {
    // Act
    const menu = await menuDe('empresa', '/doador', { 'GET /ofertas': [{ corpo: [] }] })

    // Assert
    expect(menu.getByRole('link', { name: 'Entregas e retiradas' })).toHaveAttribute(
      'href',
      '/doador/entregas',
    )
  })

  it('CA-3 (SPEC-028) · na nova oferta, só o "Nova oferta" fica marcado', async () => {
    // Act
    const menu = await menuDe('empresa', '/doador/ofertas/nova')

    // Assert
    const marcados = menu
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent)
    expect(marcados).toEqual(['Nova oferta'])
  })

  it('CA-3 (SPEC-028) · na entrega de uma oferta, "Entregas e retiradas" fica marcado', async () => {
    // Act
    const menu = await menuDe(
      'empresa',
      '/doador/ofertas/7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f/entrega',
    )

    // Assert
    expect(menu.getByRole('link', { name: 'Entregas e retiradas' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it.each([
    ['instituicao', '/instituicao'],
    ['admin', '/admin'],
  ])('CA-3 (SPEC-028) · o perfil %s não vê "Entregas e retiradas"', async (perfil, caminho) => {
    // Act
    const menu = await menuDe(perfil, caminho)

    // Assert
    expect(menu.queryByRole('link', { name: 'Entregas e retiradas' })).not.toBeInTheDocument()
  })

  it('o admin vê as aprovações marcadas também no detalhe de um cadastro', async () => {
    // Act
    const menu = await menuDe('admin', '/admin/cadastros/7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f')

    // Assert
    expect(menu.getByRole('link', { name: 'Aprovações' })).toHaveAttribute('aria-current', 'page')
    expect(menu.getByRole('link', { name: 'Administradores' })).toBeInTheDocument()
  })

  it('a barra lateral tem o "Sair" da conta', async () => {
    // Act
    await menuDe('empresa', '/doador', { 'GET /ofertas': [{ corpo: [] }] })

    // Assert
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
  })

  it('no celular, escolher um item fecha o menu', async () => {
    // Arrange
    telaEstreita()
    rotear({ 'GET /auth/sessao': [{ corpo: { perfil: 'admin' } }] })
    renderizarRotas(rotas, '/admin')
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir o menu' }))

    // Act
    fireEvent.click(screen.getByRole('link', { name: 'Denúncias' }))

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('no celular, a instituição troca de página pela barra de baixo, sem abrir o menu', async () => {
    // Arrange
    telaEstreita()

    // Act
    const menu = await menuDe('instituicao', '/instituicao/propostas', {
      'GET /propostas': [{ corpo: [proposta('7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f', 'pendente')] }],
    })

    // Assert
    expect(menu.getByRole('link', { name: /Propostas/ })).toHaveAttribute('aria-current', 'page')
    expect(await menu.findByLabelText('1 aguardando resposta')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abrir o menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
  })

  it('sem sessão, a entrada não tem menu e mostra a apresentação do Elos', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [SEM_SESSAO] })

    // Act
    renderizarRotas(rotas, '/entrar')

    // Assert
    await screen.findByRole('button', { name: 'Entrar' })
    expect(screen.getByText('Distribuição justa')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument()
  })
})
