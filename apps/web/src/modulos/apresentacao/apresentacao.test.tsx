import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { falharSemResposta, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const SEM_SESSAO = {
  status: 401,
  corpo: { status: 401, mensagem: 'Entre para continuar.', traceId: TRACE_ID },
}
const TITULO = 'O que sobra aí faz falta em outro lugar.'
const TEXTO =
  'O Elos conecta estabelecimentos que têm o que doar a instituições sociais que precisam, com distribuição justa e sem que um saiba quem é o outro.'

const PARA_QUEM_DOA = 'Doe sem precisar procurar quem recebe'
const PARA_INSTITUICOES = 'Receba pelo que precisa, não por ser conhecida'
const ANONIMATO = 'Ninguém fica devendo favor a ninguém.'
const DUVIDAS = 'Antes de se cadastrar'
const CONVITE = 'Tem algo para doar, ou precisa de algo?'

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
  fireEvent.click(within(abertura()).getByRole('link', { name: nome }))
}

function abertura() {
  return screen.getByRole('region', { name: TITULO })
}

function secao(nome: string) {
  return screen.getByRole('region', { name: nome })
}

function titulosDasSecoes() {
  return screen.getAllByRole('heading', { level: 2 }).map((titulo) => titulo.textContent)
}

// As páginas chegam por import dinâmico: carregadas antes, o primeiro teste não gasta com isso o tempo
// da espera pelo título
beforeAll(async () => {
  await Promise.all([import('./PaginaDeApresentacao'), import('./PaginaPorTrasDoElos')])
})

describe('Apresentação do Elos: quem a vê e os caminhos (SPEC-029)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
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

  it('CA-15 · o texto não fala em medicamento', async () => {
    // Act
    const { container } = await abrir()

    // Assert
    expect(container).not.toHaveTextContent(/medicamento/i)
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
    expect(screen.queryByText('O que já passou pelo Elos')).not.toBeInTheDocument()
    expect(secao(DUVIDAS)).toBeInTheDocument()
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

describe('Página inicial refeita (SPEC-030)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('CA-1 · sem sessão, o início mostra o título, o texto e os dois botões', async () => {
    // Act
    const { roteador } = await abrir()

    // Assert
    expect(roteador.state.location.pathname).toBe('/')
    expect(screen.getByText(TEXTO)).toBeInTheDocument()
    expect(within(abertura()).getByRole('link', { name: 'Quero doar' })).toBeInTheDocument()
    expect(
      within(abertura()).getByRole('link', { name: 'Sou uma instituição' }),
    ).toBeInTheDocument()
  })

  it('CA-2 · a ilustração mostra a doação nas duas telas, sem identificar ninguém', async () => {
    // Act
    await abrir()

    // Assert
    const imagem = screen.getByRole('img', {
      name: 'A mesma doação na tela do doador e na tela da instituição, sem o nome de nenhum dos dois',
    })
    expect(imagem).toHaveTextContent('Quem doa vê')
    expect(imagem).toHaveTextContent('Quem recebe vê')
    expect(within(imagem).getAllByText('Fralda geriátrica')).toHaveLength(2)
    expect(imagem).not.toHaveTextContent(/cnpj|endereço|\bkm\b/i)
    expect(imagem.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    ['Para quem doa', PARA_QUEM_DOA],
    ['Para instituições', PARA_INSTITUICOES],
    ['Dúvidas', DUVIDAS],
  ])('CA-3 · no topo, "%s" leva à seção "%s"', async (link, titulo) => {
    // Act
    await abrir()

    // Assert
    const topo = within(screen.getByRole('banner'))
    expect(topo.getByRole('link', { name: link })).toHaveAttribute('href', `#${secao(titulo).id}`)
    expect(secao(titulo).id).not.toBe('')
  })

  it('CA-3 · no topo, "Cadastrar" leva a /cadastro', async () => {
    // Arrange
    const { roteador } = await abrir()

    // Act
    fireEvent.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Cadastrar' }))

    // Assert
    expect(roteador.state.location.pathname).toBe('/cadastro')
  })

  it('CA-4 · a faixa diz o que circula no Elos', async () => {
    // Act
    await abrir()

    // Assert
    const itens = within(screen.getByRole('list', { name: 'O que circula no Elos' }))
    expect(itens.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Alimentos',
      'Produtos de higiene',
      'Materiais de limpeza',
      'Outros',
    ])
  })

  it('CA-5 · as seções aparecem na ordem', async () => {
    // Act
    await abrir()

    // Assert
    expect(titulosDasSecoes()).toEqual([
      PARA_QUEM_DOA,
      PARA_INSTITUICOES,
      ANONIMATO,
      DUVIDAS,
      CONVITE,
    ])
  })

  it('CA-6 · a seção de quem doa traz os três passos e o cadastro de doador', async () => {
    // Act
    await abrir()

    // Assert
    const doar = within(secao(PARA_QUEM_DOA))
    expect(doar.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Publique o que tem',
      'O Elos procura a instituição',
      'Entregue com um código',
    ])
    expect(doar.getByRole('link', { name: 'Quero doar' })).toHaveAttribute(
      'href',
      '/cadastro?tipo=doador',
    )
  })

  it('CA-7 · a seção das instituições traz os três passos e o cadastro de instituição', async () => {
    // Act
    await abrir()

    // Assert
    const receber = within(secao(PARA_INSTITUICOES))
    expect(receber.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Diga do que precisa',
      'Receba propostas',
      'Combine como chega',
    ])
    expect(receber.getByRole('link', { name: 'Sou uma instituição' })).toHaveAttribute(
      'href',
      '/cadastro?tipo=instituicao',
    )
  })

  it.each([
    'Doador e instituição não conhecem a identidade um do outro. As mensagens entre eles passam pelo Elos, que bloqueia telefone, e-mail, CNPJ e links.',
    'Na retirada, a instituição vê só o endereço de busca, até a retirada terminar.',
  ])('CA-8 · a seção do anonimato diz "%s"', async (texto) => {
    // Act
    await abrir()

    // Assert
    expect(within(secao(ANONIMATO)).getByText(texto)).toBeInTheDocument()
  })

  it('CA-9 · as quatro dúvidas aparecem, só com a primeira resposta aberta', async () => {
    // Act
    await abrir()

    // Assert
    const grupos = within(secao(DUVIDAS)).getAllByRole('group')
    expect(grupos.map((grupo) => grupo.querySelector('summary')?.textContent)).toEqual([
      'Quem pode participar?',
      'Posso escolher para quem doar?',
      'Quem paga a entrega?',
      'E se a instituição recusar?',
    ])
    expect(grupos.map((grupo) => grupo.hasAttribute('open'))).toEqual([true, false, false, false])
  })

  it.each([
    [
      'Quem pode participar?',
      'Estabelecimentos e instituições sociais sem fins lucrativos, com CNPJ ativo. A equipe do Elos aprova cada cadastro antes do primeiro uso.',
    ],
    [
      'Posso escolher para quem doar?',
      'Não. A plataforma conecta por prioridade, urgência, proximidade e equidade, para a doação não depender de quem é mais conhecido.',
    ],
    [
      'Quem paga a entrega?',
      'A instituição, que também pode buscar a doação no local. Nesta versão, a entrega é simulada.',
    ],
    [
      'E se a instituição recusar?',
      'A doação volta a procurar uma instituição, e quem doou não fica sabendo quem recusou.',
    ],
  ])('CA-9 · "%s" tem a sua resposta', async (pergunta, resposta) => {
    // Act
    await abrir()

    // Assert
    expect(screen.getByText(pergunta).closest('details')).toHaveTextContent(resposta)
  })

  it('CA-9 · clicar numa pergunta abre a resposta', async () => {
    // Arrange
    await abrir()
    const pergunta = screen.getByText('Quem paga a entrega?')

    // Act
    fireEvent.click(pergunta)

    // Assert
    expect(pergunta.closest('details')).toHaveAttribute('open')
  })

  it('CA-10 · com o total liberado, mostra o impacto entre o anonimato e as dúvidas', async () => {
    // Act
    await abrir(impacto(LIBERADO))

    // Assert
    const numeros = await screen.findByRole('region', { name: 'O que já passou pelo Elos' })
    expect(numeros).toHaveTextContent('27 doações concluídas')
    expect(numeros).toHaveTextContent('6 instituições atendidas')
    expect(numeros).toHaveTextContent('8 doadores ativos')
    expect(titulosDasSecoes().slice(2, 5)).toEqual([
      ANONIMATO,
      'O que já passou pelo Elos',
      DUVIDAS,
    ])
  })

  it.each([
    [
      'Participe',
      [
        ['Quero doar', '/cadastro?tipo=doador'],
        ['Sou uma instituição', '/cadastro?tipo=instituicao'],
        ['Entrar', '/entrar'],
      ],
    ],
    [
      'Conheça',
      [
        ['Para quem doa', '#doar'],
        ['Para instituições', '#receber'],
        ['Dúvidas', '#duvidas'],
      ],
    ],
    [
      'O projeto',
      [
        ['Por trás do Elos', '/por-tras-do-elos'],
        ['Código no GitHub', 'https://github.com/rafasdoliveira/elos'],
        ['Termos e privacidade', '/termos'],
      ],
    ],
  ])('CA-11 · o rodapé traz o grupo "%s"', async (grupo, links) => {
    // Act
    await abrir()

    // Assert
    const rodape = within(screen.getByRole('contentinfo'))
    const itens = within(rodape.getByRole('navigation', { name: grupo })).getAllByRole('link')
    expect(itens.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(links)
  })

  it('CA-11 · o rodapé traz a marca, a frase e o código em outra aba', async () => {
    // Act
    await abrir()

    // Assert
    const rodape = within(screen.getByRole('contentinfo'))
    expect(rodape.getByText('Elos')).toBeInTheDocument()
    expect(rodape.getByText('Conectamos quem tem a quem precisa.')).toBeInTheDocument()
    expect(rodape.getByRole('link', { name: 'Código no GitHub' })).toHaveAttribute(
      'target',
      '_blank',
    )
  })

  it('CA-12 · o rodapé termina com a origem do projeto', async () => {
    // Act
    await abrir()

    // Assert
    expect(screen.getByRole('contentinfo').textContent).toMatch(
      /Projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor\.$/,
    )
  })

  it.each([
    ['sem sessão', SEM_SESSAO],
    ['com sessão', { corpo: { perfil: 'empresa' } }],
  ])('CA-13 · %s, "Por trás do Elos" abre com a volta e o código', async (_caso, sessao) => {
    // Arrange
    rotear({ 'GET /auth/sessao': [sessao], 'POST /auth/renovar': [SEM_SESSAO] })

    // Act
    renderizarRotas(rotas, '/por-tras-do-elos')

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Por trás do Elos' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Código no GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/rafasdoliveira/elos',
    )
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
  ])('CA-13 · "Por trás do Elos" traz "%s"', async (titulo, texto) => {
    // Act
    renderizarRotas(rotas, '/por-tras-do-elos')

    // Assert
    expect(await screen.findByRole('heading', { level: 2, name: titulo })).toBeInTheDocument()
    expect(screen.getByText(texto)).toBeInTheDocument()
  })
})
