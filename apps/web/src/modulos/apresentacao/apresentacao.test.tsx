import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { falharSemResposta, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const SEM_SESSAO = {
  status: 401,
  corpo: { status: 401, mensagem: 'Entre para continuar.', traceId: TRACE_ID },
}
const TITULO = 'Conectamos quem tem a quem precisa.'
const TEXTO =
  'Doações de estabelecimentos para instituições sociais, com distribuição justa e anonimato entre as partes.'

const EM_FORMACAO = { emFormacao: true }
const LIBERADO = {
  emFormacao: false,
  doacoes: 27,
  instituicoes: 6,
  doadores: 8,
  categorias: [],
}

type Resposta = { status?: number; corpo?: unknown }

function impacto(total: unknown): Resposta {
  return { corpo: { mes: EM_FORMACAO, total, atualizadoEm: '2026-12-10T18:05:00.000Z' } }
}

async function abrir(doImpacto: Resposta = impacto(EM_FORMACAO)) {
  rotear({
    'GET /auth/sessao': [SEM_SESSAO],
    'POST /auth/renovar': [SEM_SESSAO],
    'GET /impacto': [doImpacto],
  })
  const resultado = renderizarRotas(rotas, '/')
  await screen.findByRole('heading', { level: 1, name: TITULO })
  return resultado
}

function abrirComSessao(perfil: string) {
  rotear({ 'GET /auth/sessao': [{ corpo: { perfil } }], 'GET /ofertas': [{ corpo: [] }] })
  return renderizarRotas(rotas, '/')
}

function clicar(nome: string) {
  fireEvent.click(screen.getByRole('link', { name: nome }))
}

function secao(nome: string) {
  return screen.getByRole('region', { name: nome })
}

function titulosDasSecoes() {
  return screen.getAllByRole('heading', { level: 2 }).map((titulo) => titulo.textContent)
}

describe('Apresentação do Elos (SPEC-029)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('CA-1 · sem sessão, o início mostra o título, o texto e os dois botões', async () => {
    // Act
    const { roteador } = await abrir()

    // Assert
    expect(roteador.state.location.pathname).toBe('/')
    expect(screen.getByText(TEXTO)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quero doar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sou uma instituição' })).toBeInTheDocument()
  })

  it.each([
    ['empresa', '/doador'],
    ['instituicao', '/instituicao'],
    ['admin', '/admin'],
  ])('CA-2 · com a sessão de %s, o início leva a %s', async (perfil, painel) => {
    // Act
    const { roteador } = abrirComSessao(perfil)

    // Assert
    await vi.waitFor(() => expect(roteador.state.location.pathname).toBe(painel))
    expect(screen.queryByText(TITULO)).not.toBeInTheDocument()
  })

  it('CA-3 · no app instalado, sem sessão, o início leva a /entrar', async () => {
    // Arrange
    const original = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((consulta) => ({
      ...original(consulta),
      matches: consulta === '(display-mode: standalone)',
    }))
    rotear({ 'GET /auth/sessao': [SEM_SESSAO], 'POST /auth/renovar': [SEM_SESSAO] })

    // Act
    const { roteador } = renderizarRotas(rotas, '/')

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('CA-4 · com a api fora do ar, o início mostra a apresentação', async () => {
    // Arrange
    falharSemResposta()

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
  })

  it.each(['/doador', '/instituicao', '/admin'])(
    'CA-5 · sem sessão, %s continua levando a /entrar',
    async (caminho) => {
      // Arrange
      rotear({ 'GET /auth/sessao': [SEM_SESSAO], 'POST /auth/renovar': [SEM_SESSAO] })

      // Act
      const { roteador } = renderizarRotas(rotas, caminho)

      // Assert
      await screen.findByRole('button', { name: 'Entrar' })
      expect(roteador.state.location.pathname).toBe('/entrar')
    },
  )

  it('CA-6 · "Quero doar" abre o cadastro de doador', async () => {
    // Arrange
    const { roteador } = await abrir()

    // Act
    clicar('Quero doar')

    // Assert
    const tipo = await screen.findByRole('button', { name: 'Sou estabelecimento (doador)' })
    expect(tipo).toHaveAttribute('aria-pressed', 'true')
    expect(roteador.state.location).toMatchObject({ pathname: '/cadastro', search: '?tipo=doador' })
  })

  it('CA-7 · "Sou uma instituição" abre o cadastro de instituição, com a frente', async () => {
    // Arrange
    const { roteador } = await abrir()

    // Act
    clicar('Sou uma instituição')

    // Assert
    const tipo = await screen.findByRole('button', { name: 'Sou instituição (ONG)' })
    expect(tipo).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Frente principal')).toBeInTheDocument()
    expect(roteador.state.location).toMatchObject({
      pathname: '/cadastro',
      search: '?tipo=instituicao',
    })
  })

  it.each(['/cadastro', '/cadastro?tipo=outro'])(
    'CA-8 · %s abre com o tipo doador',
    async (caminho) => {
      // Act
      renderizarRotas(rotas, caminho)

      // Assert
      const tipo = await screen.findByRole('button', { name: 'Sou estabelecimento (doador)' })
      expect(tipo).toHaveAttribute('aria-pressed', 'true')
    },
  )

  it('CA-9 · "Entrar", no topo, leva a /entrar', async () => {
    // Arrange
    const { roteador } = await abrir()

    // Act
    fireEvent.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Entrar' }))

    // Assert
    await screen.findByRole('button', { name: 'Entrar' })
    expect(roteador.state.location.pathname).toBe('/entrar')
  })

  it('CA-10 · o rodapé traz os termos, o código e a origem do projeto', async () => {
    // Act
    await abrir()

    // Assert
    const rodape = within(screen.getByRole('contentinfo'))
    const codigo = rodape.getByRole('link', { name: 'Código no GitHub' })
    expect(rodape.getByRole('link', { name: 'Termos de uso e privacidade' })).toHaveAttribute(
      'href',
      '/termos',
    )
    expect(codigo).toHaveAttribute('href', 'https://github.com/rafasdoliveira/elos')
    expect(codigo).toHaveAttribute('target', '_blank')
    expect(
      rodape.getByText(
        'Projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-11 · as seções aparecem na ordem, e o problema é explicado', async () => {
    // Act
    await abrir()

    // Assert
    expect(titulosDasSecoes()).toEqual([
      'O problema',
      'Como funciona',
      'O que nos diferencia',
      'Por trás do Elos',
    ])
    expect(secao('O problema')).toHaveTextContent(
      'Sobra de um lado, falta do outro. Comércios descartam produtos bons enquanto instituições precisam deles, e as doações costumam ir para as organizações mais conhecidas.',
    )
  })

  it('CA-12 · "Como funciona" traz os quatro passos numerados', async () => {
    // Act
    await abrir()

    // Assert
    const passos = within(secao('Como funciona')).getAllByRole('listitem')
    const titulos = passos.map((passo) => within(passo).getByRole('heading').textContent)
    expect(titulos).toEqual([
      'A instituição diz do que precisa',
      'O doador informa o que tem',
      'O Elos conecta',
      'A doação chega',
    ])
    passos.forEach((passo, indice) => {
      expect(within(passo).getByText(String(indice + 1))).toBeInTheDocument()
    })
    expect(passos[3]).toHaveTextContent(
      'Por entrega ou por retirada combinada. Nesta versão, a entrega é simulada.',
    )
  })

  it.each([
    ['Anonimato', 'Doador e instituição não conhecem a identidade um do outro.'],
    [
      'Distribuição justa',
      'A plataforma conecta por prioridade, urgência, proximidade e equidade.',
    ],
  ])('CA-13 · "O que nos diferencia" traz "%s"', async (titulo, texto) => {
    // Act
    await abrir()

    // Assert
    const diferenciais = within(secao('O que nos diferencia'))
    expect(diferenciais.getByRole('heading', { name: titulo })).toBeInTheDocument()
    expect(diferenciais.getByText(texto)).toBeInTheDocument()
  })

  it.each([
    [
      'Serviços independentes',
      'Cada serviço tem o próprio banco e conversa com os outros só por HTTP.',
    ],
    ['Entrega contínua', 'Toda mudança passa por testes antes de ser publicada.'],
    [
      'Infraestrutura como código',
      'O servidor e os ambientes são descritos em Ansible e Terraform.',
    ],
    ['Segurança no caminho', 'O Trivy procura vulnerabilidades no código e nas imagens.'],
    ['Observabilidade', 'Logs e métricas mostram o que acontece em cada requisição.'],
  ])('CA-14 · "Por trás do Elos" traz "%s"', async (titulo, texto) => {
    // Act
    await abrir()

    // Assert
    const engenharia = within(secao('Por trás do Elos'))
    expect(engenharia.getByRole('heading', { name: titulo })).toBeInTheDocument()
    expect(engenharia.getByText(texto)).toBeInTheDocument()
  })

  it('CA-15 · o texto não fala em medicamento', async () => {
    // Act
    const { container } = await abrir()

    // Assert
    expect(container).not.toHaveTextContent(/medicamento/i)
  })

  it('CA-16 · com o total liberado, mostra o impacto antes de "Por trás do Elos"', async () => {
    // Act
    await abrir(impacto(LIBERADO))

    // Assert
    const nosso = await screen.findByRole('region', { name: 'Nosso impacto' })
    expect(nosso).toHaveTextContent('27 doações concluídas')
    expect(nosso).toHaveTextContent('6 instituições atendidas')
    expect(nosso).toHaveTextContent('8 doadores ativos')
    expect(titulosDasSecoes().slice(2)).toEqual([
      'O que nos diferencia',
      'Nosso impacto',
      'Por trás do Elos',
    ])
  })

  it.each([
    ['o total em formação', impacto(EM_FORMACAO)],
    ['uma falha da api', { status: 500 }],
  ])('CA-17 · com %s, o impacto não aparece e o resto continua', async (_caso, resposta) => {
    // Act
    const { clienteDeConsultas } = await abrir(resposta)

    // Assert
    await vi.waitFor(() =>
      expect(clienteDeConsultas.getQueryState(['impacto', 'plataforma'])?.fetchStatus).toBe('idle'),
    )
    expect(screen.queryByText('Nosso impacto')).not.toBeInTheDocument()
    expect(secao('Por trás do Elos')).toBeInTheDocument()
  })

  it('CA-20 · há um só título de nível 1, e cada seção é nomeada pelo seu título', async () => {
    // Act
    await abrir()

    // Assert
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    for (const titulo of titulosDasSecoes()) {
      expect(secao(titulo ?? '')).toBeInTheDocument()
    }
  })
})
