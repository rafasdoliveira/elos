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

const MENSAGEM_DA_VALIDADE =
  'A validade precisa ser a partir de amanhã. Produtos que vencem hoje não podem ser doados pelo Elos.'

function preencherOferta(validade = '2026-12-09') {
  digitar('Produto', 'Pão francês')
  digitar('Categoria', 'alimentos')
  digitar('Validade', validade)
  preencherItem()
  // Vai de moto: o telefone para a coleta é obrigatório (SPEC-019, CA-12)
  digitar('Telefone para a coleta', '(85) 90000-0001')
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
      telefoneParaColeta: '(85) 90000-0001',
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
    expect(await screen.findByText(MENSAGEM_DA_VALIDADE)).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /ofertas')).toBe(0)
  })

  it('CA-10 · recusa a validade de hoje e não envia', async () => {
    // Arrange
    const adaptador = abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta('2026-12-08')

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText(MENSAGEM_DA_VALIDADE)).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /ofertas')).toBe(0)
  })

  it('CA-11 · publica com a validade de amanhã', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta('2026-12-09')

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
    expect(await screen.findByText(MENSAGEM_DA_VALIDADE)).toBeInTheDocument()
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
    fireEvent.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Nova oferta' }),
    )

    // Assert
    expect(await screen.findByRole('heading', { name: 'Nova oferta' })).toBeInTheDocument()
  })
})

const OUTRO_ID = '0f1e2d3c-4b5a-4968-8776-655443322110'

function ofertaListada(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    produto: 'Pão francês',
    categoria: 'alimentos',
    validade: '2026-12-09',
    itens: 1,
    modo: 'moto',
    situacao: 'disponivel',
    ...dados,
  }
}

function erroDaApi(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: '4bf92f3577b34da6a3ce929d0e0e4736' } }
}

function abrirPainel(
  ofertas: unknown[],
  extras: Record<string, { status?: number; corpo?: unknown }[]> = {},
) {
  const adaptador = rotear({
    'GET /auth/sessao': [DOADOR],
    'GET /ofertas': [{ corpo: ofertas }],
    ...extras,
  })
  renderizarRotas(rotas, '/doador')
  return adaptador
}

async function abrirCancelamento() {
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar oferta' }))
  return screen.findByRole('dialog', { name: 'Cancelar oferta' })
}

describe('minhas ofertas (SPEC-008)', () => {
  it('CA-1 · lista as ofertas na ordem da api, com categoria, validade, itens, modo e situação', async () => {
    // Arrange
    const nova = ofertaListada({
      id: OUTRO_ID,
      produto: 'Pão de forma',
      categoria: 'outros',
      validade: '2026-12-10',
      itens: 3,
      modo: 'carro',
    })

    // Act
    abrirPainel([nova, ofertaListada()])

    // Assert
    const secao = await screen.findByRole('region', { name: 'Minhas ofertas' })
    const linhas = await within(secao).findAllByRole('listitem')
    const primeira = within(linhas[0] as HTMLElement)
    expect(primeira.getByText('Pão de forma')).toBeInTheDocument()
    expect(primeira.getByText('Outros')).toBeInTheDocument()
    expect(primeira.getByText('Validade 10/12/2026')).toBeInTheDocument()
    expect(primeira.getByText('3 itens')).toBeInTheDocument()
    expect(primeira.getByText('Entrega de carro')).toBeInTheDocument()
    expect(within(linhas[1] as HTMLElement).getByText('Pão francês')).toBeInTheDocument()
    expect(within(linhas[1] as HTMLElement).getByText('1 item')).toBeInTheDocument()
  })

  it('CA-1 · a retirada a confirmar vem antes, e as encerradas, por último', async () => {
    // Arrange
    const lista = [
      ofertaListada({ produto: 'Encerrada', situacao: 'expirada' }),
      ofertaListada({ id: OUTRO_ID, produto: 'Ativa' }),
      ofertaListada({
        id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        produto: 'A retirar',
        situacao: 'conectada',
      }),
    ]

    // Act
    abrirPainel(lista)

    // Assert
    const secao = await screen.findByRole('region', { name: 'Minhas ofertas' })
    const linhas = await within(secao).findAllByRole('listitem')
    const produtos = linhas.map(
      (linha) => linha.textContent?.match(/^(A retirar|Ativa|Encerrada)/)?.[0],
    )
    expect(produtos).toEqual(['A retirar', 'Ativa', 'Encerrada'])
  })

  it('CA-2 · mostra "Aguardando conexão" para a oferta disponível', async () => {
    // Act
    abrirPainel([ofertaListada()])

    // Assert
    expect(await screen.findByText('Aguardando conexão')).toBeInTheDocument()
  })

  it('CA-3 · sem ofertas, mostra a mensagem e o "Nova oferta"', async () => {
    // Act
    abrirPainel([])

    // Assert
    expect(await screen.findByText('Você ainda não publicou ofertas.')).toBeInTheDocument()
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Nova oferta' }),
    ).toBeInTheDocument()
  })

  it('CA-6 · cancela pelo diálogo, mostra "Oferta cancelada." e a lista atualizada', async () => {
    // Arrange
    const adaptador = abrirPainel([ofertaListada()], {
      'GET /ofertas': [
        { corpo: [ofertaListada()] },
        { corpo: [ofertaListada({ situacao: 'cancelada' })] },
      ],
      [`POST /ofertas/${ID}/cancelamento`]: [{ status: 204 }],
    })
    const dialogo = await abrirCancelamento()

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar cancelamento' }))

    // Assert
    expect(await screen.findByText('Oferta cancelada.')).toBeInTheDocument()
    expect(await screen.findByText('Cancelada')).toBeInTheDocument()
    expect(chamadasA(adaptador, `POST /ofertas/${ID}/cancelamento`)).toBe(1)
  })

  it('CA-7 · "Voltar" fecha o diálogo sem cancelar', async () => {
    // Arrange
    const adaptador = abrirPainel([ofertaListada()])
    const dialogo = await abrirCancelamento()

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Voltar' }))

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chamadasA(adaptador, `POST /ofertas/${ID}/cancelamento`)).toBe(0)
  })

  it('CA-8 · a oferta cancelada não tem "Cancelar oferta"', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'cancelada' })])

    // Assert
    expect(await screen.findByText('Cancelada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar oferta' })).not.toBeInTheDocument()
  })

  it('CA-8 · mostra a recusa da api quando a oferta já não pode ser cancelada', async () => {
    // Arrange
    abrirPainel([ofertaListada()], {
      [`POST /ofertas/${ID}/cancelamento`]: [
        erroDaApi(409, 'Só ofertas aguardando conexão podem ser canceladas.'),
      ],
    })
    const dialogo = await abrirCancelamento()

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar cancelamento' }))

    // Assert
    expect(
      await screen.findByText(/Só ofertas aguardando conexão podem ser canceladas\./),
    ).toBeInTheDocument()
  })

  it('CA-12 · a oferta expirada mostra "Expirada" e não tem "Cancelar oferta"', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'expirada' })])

    // Assert
    expect(await screen.findByText('Expirada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar oferta' })).not.toBeInTheDocument()
  })

  it('CA-16 (SPEC-010) · a oferta em proposta mostra "Aguardando resposta da instituição" e não tem "Cancelar oferta"', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'em-proposta' })])

    // Assert
    expect(await screen.findByText('Aguardando resposta da instituição')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar oferta' })).not.toBeInTheDocument()
  })

  it('CA-11 (SPEC-011) · a oferta conectada mostra "Conectada" (SPEC-020) e não tem "Cancelar oferta"', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'conectada' })])

    // Assert
    expect(await screen.findByText('Conectada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar oferta' })).not.toBeInTheDocument()
  })
})

describe('Confirmar retirada (SPEC-012)', () => {
  const RETIRADA = `POST /ofertas/${ID}/retirada`

  function digitar(codigo: string) {
    fireEvent.change(screen.getByLabelText('Código de retirada'), { target: { value: codigo } })
  }

  it('CA-5 · a oferta conectada tem o botão "Confirmar retirada"', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'conectada' })])

    // Assert
    expect(await screen.findByRole('button', { name: 'Confirmar retirada' })).toBeInTheDocument()
  })

  it('CA-6 · o código certo, em minúsculas, mostra o aviso e a doação concluída', async () => {
    // Arrange
    const adaptador = abrirPainel([ofertaListada({ situacao: 'conectada' })], {
      'GET /ofertas': [
        { corpo: [ofertaListada({ situacao: 'conectada' })] },
        { corpo: [ofertaListada({ situacao: 'concluida' })] },
      ],
      [RETIRADA]: [{ status: 204 }],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar retirada' }))
    digitar(' k7m2qx ')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))

    // Assert
    expect(
      await screen.findByText('Retirada confirmada. Obrigado pela doação!'),
    ).toBeInTheDocument()
    expect(await screen.findByText('Concluída')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmar retirada' })).not.toBeInTheDocument()
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({ codigo: 'K7M2QX' })
  })

  it('CA-7 · o código errado mostra a mensagem da api no campo', async () => {
    // Arrange
    abrirPainel([ofertaListada({ situacao: 'conectada' })], {
      [RETIRADA]: [erroDaApi(422, 'Código não confere. Confira com quem veio buscar.')],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar retirada' }))
    digitar('AAAAAA')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))

    // Assert
    expect(
      await screen.findByText('Código não confere. Confira com quem veio buscar.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Código de retirada')).toHaveAttribute('aria-invalid', 'true')
  })

  it.each([[''], ['K7M2Q']])(
    'CA-8 · com "%s", pede o código de 6 caracteres e nada é enviado',
    async (codigo) => {
      // Arrange
      const adaptador = abrirPainel([ofertaListada({ situacao: 'conectada' })], {
        [RETIRADA]: [{ status: 204 }],
      })
      fireEvent.click(await screen.findByRole('button', { name: 'Confirmar retirada' }))
      digitar(codigo)

      // Act
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))

      // Assert
      expect(await screen.findByText('Informe o código de 6 caracteres.')).toBeInTheDocument()
      expect(chamadasA(adaptador, RETIRADA)).toBe(0)
    },
  )
})

describe('Telefone para a coleta (SPEC-019)', () => {
  it('CA-12 · a oferta de moto sem telefone mostra "Informe um telefone com DDD." e não publica', async () => {
    // Arrange
    const adaptador = abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })
    preencherOferta()
    digitar('Telefone para a coleta', '')

    // Act
    clicar('Publicar oferta')

    // Assert
    expect(await screen.findByText('Informe um telefone com DDD.')).toBeInTheDocument()
    expect(screen.getByText('Só o entregador recebe este número.')).toBeInTheDocument()
    expect(adaptador.mock.calls.some(([c]) => c.url === '/ofertas' && c.method === 'post')).toBe(
      false,
    )
  })

  it('CA-13 · a oferta que vai por entrega mostra o código e não "Confirmar retirada"', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'conectada', codigoDaEntrega: 'ENT-7K2M' })])

    // Assert
    expect(
      await screen.findByText('Entrega ENT-7K2M: entregue ao entregador com este código.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmar retirada' })).not.toBeInTheDocument()
  })

  it('CA-12 · a oferta com item refrigerado não pede telefone', async () => {
    // Arrange
    abrir()
    await screen.findByRole('heading', { name: 'Nova oferta' })

    // Act
    fireEvent.click(screen.getByLabelText('Refrigerado'))

    // Assert
    expect(screen.queryByLabelText('Telefone para a coleta')).not.toBeInTheDocument()
  })
})

describe('Situação e destino anônimo (SPEC-020)', () => {
  const DESTINO = 'Destino: Instituição atendida pelo Elos'

  it('CA-1 · a oferta conectada mostra "Conectada" e o destino anônimo', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'conectada' })])

    // Assert
    expect(await screen.findByText('Conectada')).toBeInTheDocument()
    expect(screen.getByText(DESTINO)).toBeInTheDocument()
  })

  it('CA-2 · a oferta concluída mostra "Concluída" e o destino, sem os botões', async () => {
    // Act
    abrirPainel([ofertaListada({ situacao: 'concluida' })])

    // Assert
    expect(await screen.findByText('Concluída')).toBeInTheDocument()
    expect(screen.getByText(DESTINO)).toBeInTheDocument()
    for (const botao of ['Cancelar oferta', 'Confirmar retirada']) {
      expect(screen.queryByRole('button', { name: botao })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('link', { name: 'Combinar a retirada' })).not.toBeInTheDocument()
  })

  it.each([
    ['disponivel', 'Aguardando conexão'],
    ['em-proposta', 'Aguardando resposta da instituição'],
    ['expirada', 'Expirada'],
    ['cancelada', 'Cancelada'],
  ] as const)('CA-3 · a oferta %s ("%s") não mostra o destino', async (situacao, rotulo) => {
    // Act
    abrirPainel([ofertaListada({ situacao })])

    // Assert
    expect(await screen.findByText(rotulo)).toBeInTheDocument()
    expect(screen.queryByText(/^Destino:/)).not.toBeInTheDocument()
  })
})
