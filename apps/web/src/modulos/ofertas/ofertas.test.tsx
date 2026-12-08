import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const DOADOR = { corpo: { perfil: 'empresa' } }
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'

type Medidas = {
  quantidade?: string
  peso?: string
  comprimento?: string
  largura?: string
  altura?: string
}

function abrir() {
  const adaptador = rotear({
    'GET /auth/sessao': [DOADOR],
    'POST /ofertas': [{ status: 201, corpo: { id: ID, modo: 'moto' } }],
  })
  renderizarRotas(rotas, '/doador/ofertas/nova')
  return adaptador
}

function digitar(rotulo: string, valor: string, indice = 0) {
  fireEvent.change(screen.getAllByLabelText(rotulo)[indice] as HTMLElement, {
    target: { value: valor },
  })
}

function preencherItem(medidas: Medidas = {}, indice = 0) {
  digitar('Quantidade', medidas.quantidade ?? '10', indice)
  digitar('Peso da unidade (kg)', medidas.peso ?? '0.5', indice)
  digitar('Comprimento (cm)', medidas.comprimento ?? '30', indice)
  digitar('Largura (cm)', medidas.largura ?? '20', indice)
  digitar('Altura (cm)', medidas.altura ?? '10', indice)
}

function preencherOferta(validade = '2026-12-09') {
  digitar('Produto', 'Pão francês')
  digitar('Categoria', 'alimentos')
  digitar('Validade', validade)
  preencherItem()
}

function clicar(nome: string) {
  fireEvent.click(screen.getByRole('button', { name: nome }))
}

describe('nova oferta', () => {
  beforeEach(() => {
    // 08/12/2026, 12:00 em Fortaleza; só o Date, para os temporizadores do TanStack Query seguirem
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-08T15:00:00Z') })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('CA-1 · publica e leva ao painel do doador com "Oferta publicada."', async () => {
    // Arrange
    const adaptador = abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta()

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText('Oferta publicada.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Painel do doador' })).toBeInTheDocument()
    const [config] = adaptador.mock.calls.find(([c]) => c.url === '/ofertas') ?? []
    expect(JSON.parse(String(config?.data))).toEqual({
      produto: 'Pão francês',
      categoria: 'alimentos',
      validade: '2026-12-09',
      condicoes: '',
      itens: [
        {
          quantidade: 10,
          pesoDaUnidade: 0.5,
          comprimento: 30,
          largura: 20,
          altura: 10,
          fragil: false,
          refrigerado: false,
        },
      ],
    })
  })

  it('CA-2 · "Adicionar item" mostra um novo item, e cada um ganha "Remover item"', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })

    // Act
    clicar('Adicionar item')

    // Assert
    const item = screen.getByRole('group', { name: 'Item 2' })
    for (const rotulo of [
      'Quantidade',
      'Peso da unidade (kg)',
      'Comprimento (cm)',
      'Largura (cm)',
      'Altura (cm)',
    ]) {
      expect(within(item).getByLabelText(rotulo)).toBeInTheDocument()
    }
    expect(within(item).getByRole('checkbox', { name: 'Frágil' })).toBeInTheDocument()
    expect(within(item).getByRole('checkbox', { name: 'Refrigerado' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Remover item' })).toHaveLength(2)
  })

  it('CA-3 · o único item não tem "Remover item"', async () => {
    // Act
    abrir()

    // Assert
    await screen.findByRole('heading', { name: 'Nova oferta' })
    expect(screen.queryByRole('button', { name: 'Remover item' })).not.toBeInTheDocument()
  })

  it('CA-4 · mostra "Entrega de moto" com até 20 kg e 60 litros', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })

    // Act
    preencherItem()

    // Assert
    expect(await screen.findByText('Entrega de moto')).toBeInTheDocument()
  })

  it('CA-5 · mostra "Entrega de carro" acima de 20 kg', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })

    // Act
    preencherItem({ quantidade: '50' })

    // Assert
    expect(await screen.findByText('Entrega de carro')).toBeInTheDocument()
  })

  it('CA-6 · mostra "Só retirada" acima de 150 kg', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })

    // Act
    preencherItem({ quantidade: '400' })

    // Assert
    expect(
      await screen.findByText('Só retirada: a oferta passa do limite de entrega.'),
    ).toBeInTheDocument()
  })

  it('CA-7 · mostra "Só retirada" com um item refrigerado', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherItem()

    // Act
    fireEvent.click(screen.getByRole('checkbox', { name: 'Refrigerado' }))

    // Assert
    expect(
      await screen.findByText('Só retirada: itens refrigerados não vão por entrega.'),
    ).toBeInTheDocument()
  })

  it('CA-10 · recusa a validade de ontem e não envia', async () => {
    // Arrange
    const adaptador = abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta('2026-12-07')

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(
      await screen.findByText('A validade já passou. Ofertas vencidas não podem ser publicadas.'),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /ofertas')).toBe(0)
  })

  it('CA-11 · publica com a validade de hoje', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta('2026-12-08')

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText('Oferta publicada.')).toBeInTheDocument()
  })

  it('CA-12 · lista as categorias, com "Medicamentos" desabilitada e sem campo de frente', async () => {
    // Act
    abrir()

    // Assert
    const categoria = await screen.findByLabelText('Categoria')
    const opcoes = within(categoria).getAllByRole('option')
    expect(opcoes.map((opcao) => opcao.textContent)).toEqual([
      'Escolha a categoria',
      'Alimentos',
      'Produtos de higiene',
      'Materiais de limpeza',
      'Outros',
      'Medicamentos',
    ])
    expect(within(categoria).getByRole('option', { name: 'Medicamentos' })).toBeDisabled()
    expect(
      screen.getByText('Em breve: medicamentos dependem de regra sanitária própria.'),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText(/frente/i)).not.toBeInTheDocument()
  })

  it('CA-14 · "Condições" avisa para não escrever dados do estabelecimento', async () => {
    // Act
    abrir()

    // Assert
    expect(await screen.findByLabelText('Condições')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Não escreva o nome do estabelecimento, telefone, e-mail ou endereço: a instituição não sabe quem doou.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-15 · sem os campos obrigatórios, mostra "Campo obrigatório." e não envia', async () => {
    // Arrange
    const adaptador = abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })

    // Act
    clicar('Publicar oferta')

    // Assert
    // Produto, categoria, validade e as cinco medidas do item
    expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(8)
    expect(chamadasA(adaptador, 'POST /ofertas')).toBe(0)
  })

  it('CA-16 · com a quantidade zero, mostra "Informe um valor maior que zero."', async () => {
    // Arrange
    const adaptador = abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta()
    digitar('Quantidade', '0')

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText('Informe um valor maior que zero.')).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /ofertas')).toBe(0)
  })

  it('CA-10 · mostra a validade vencida junto com os outros campos obrigatórios', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    digitar('Validade', '2026-12-07')

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(
      await screen.findByText('A validade já passou. Ofertas vencidas não podem ser publicadas.'),
    ).toBeInTheDocument()
  })

  it('CA-16 · com as condições acima de 500 caracteres, mostra "Use até 500 caracteres."', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta()
    digitar('Condições', 'a'.repeat(501))

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText('Use até 500 caracteres.')).toBeInTheDocument()
  })

  it('CA-16 · com o produto acima de 120 caracteres, mostra "Use até 120 caracteres."', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta()
    digitar('Produto', 'a'.repeat(121))

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText('Use até 120 caracteres.')).toBeInTheDocument()
  })
})

describe('painel do doador', () => {
  it('CA-1 · leva à "Nova oferta"', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [DOADOR] })
    renderizarRotas(rotas, '/doador')

    // Act
    fireEvent.click(await screen.findByRole('link', { name: 'Nova oferta' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Nova oferta' })).toBeInTheDocument()
  })
})
