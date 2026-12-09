import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const INSTITUICAO = { corpo: { perfil: 'instituicao' } }
const ALIMENTACAO = { corpo: { frente: 'alimentacao' } }
const REGISTRO = 'POST /necessidades'
const ABERTAS = 'GET /necessidades?situacao=aberta'

function necessidade(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    descricao: 'Arroz',
    categoria: 'alimentos',
    quantidade: 60,
    atendido: 0,
    unidade: 'pacotes',
    prioridade: 'alta',
    dataLimite: null,
    situacao: 'aberta',
    criadaEm: '2026-12-08T12:00:00.000Z',
    encerradaEm: null,
    motivoDoEncerramento: null,
    ...dados,
  }
}

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

function preencherArroz() {
  preencher('O que precisamos', 'Arroz')
  preencher('Categoria', 'alimentos')
  preencher('Quantidade', '60')
  preencher('Unidade', 'pacotes')
  preencher('Prioridade', 'alta')
}

async function abrirANova(frente = ALIMENTACAO, extras = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [INSTITUICAO],
    'GET /necessidades/frente': [frente],
    ...extras,
  })
  renderizarRotas(rotas, '/instituicao/necessidades/nova')
  await screen.findByLabelText('O que precisamos')
  return adaptador
}

async function abrirALista(situacao: string, lista: unknown[], extras = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [INSTITUICAO],
    [`GET /necessidades?situacao=${situacao}`]: [{ corpo: lista }],
    ...extras,
  })
  renderizarRotas(rotas, `/instituicao/necessidades?situacao=${situacao}`)
  await screen.findByRole('heading', { name: 'Necessidades' })
  return adaptador
}

function registrar() {
  fireEvent.click(screen.getByRole('button', { name: 'Registrar necessidade' }))
}

function corpoEnviado(adaptador: ReturnType<typeof rotear>, metodo: string): unknown {
  const chamada = adaptador.mock.calls.find(([config]) => config.method === metodo)
  return JSON.parse(String(chamada?.[0].data))
}

describe('Nova necessidade', () => {
  it('chega pelo botão "Necessidades" do painel da instituição', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [INSTITUICAO], [ABERTAS]: [{ corpo: [] }] })
    renderizarRotas(rotas, '/instituicao')

    // Act
    fireEvent.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Necessidades' }),
    )

    // Assert
    expect(await screen.findByRole('heading', { name: 'Necessidades' })).toBeInTheDocument()
  })

  it('CA-1 · registra e leva às abertas com o aviso e o item', async () => {
    // Arrange
    const adaptador = await abrirANova(ALIMENTACAO, {
      [REGISTRO]: [{ status: 201, corpo: necessidade() }],
      [ABERTAS]: [{ corpo: [necessidade()] }],
    })
    preencherArroz()

    // Act
    registrar()

    // Assert
    expect(await screen.findByText('Necessidade registrada.')).toBeInTheDocument()
    expect(await screen.findByText('0 de 60 pacotes')).toBeInTheDocument()
    expect(screen.getByText('Arroz')).toBeInTheDocument()
    expect(screen.getByText('Prioridade alta')).toBeInTheDocument()
    expect(corpoEnviado(adaptador, 'post')).toEqual({
      descricao: 'Arroz',
      categoria: 'alimentos',
      quantidade: 60,
      unidade: 'pacotes',
      prioridade: 'alta',
    })
  })

  it('CA-2 · mostra só as categorias da frente de alimentação', async () => {
    // Act
    await abrirANova()

    // Assert
    const opcoes = within(screen.getByLabelText('Categoria')).getAllByRole('option')
    expect(opcoes.map((opcao) => opcao.textContent)).toEqual([
      'Escolha a categoria',
      'Alimentos',
      'Outros',
    ])
  })

  it('CA-2 · na saúde, medicamentos aparece desabilitada com "Em breve"', async () => {
    // Act
    await abrirANova({ corpo: { frente: 'saude' } })

    // Assert
    const medicamentos = screen.getByRole('option', { name: 'Medicamentos (Em breve)' })
    expect(medicamentos).toBeDisabled()
  })

  it('CA-3 · a recusa da categoria pela api aparece na tela', async () => {
    // Arrange
    const mensagem = 'Esta categoria não é aceita pela frente da instituição.'
    await abrirANova(ALIMENTACAO, { [REGISTRO]: [erro(422, mensagem)] })
    preencherArroz()

    // Act
    registrar()

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('CA-5 · vazio, mostra "Campo obrigatório." nos campos e não envia', async () => {
    // Arrange
    const adaptador = await abrirANova()

    // Act
    registrar()

    // Assert
    expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(5)
    expect(chamadasA(adaptador, REGISTRO)).toBe(0)
  })

  it('CA-5 · a quantidade zero mostra "Informe uma quantidade maior que zero."', async () => {
    // Arrange
    const adaptador = await abrirANova()
    preencherArroz()
    preencher('Quantidade', '0')

    // Act
    registrar()

    // Assert
    expect(await screen.findByText('Informe uma quantidade maior que zero.')).toBeInTheDocument()
    expect(chamadasA(adaptador, REGISTRO)).toBe(0)
  })

  it('CA-6 · "O que precisamos" acima de 120 caracteres mostra "Use até 120 caracteres."', async () => {
    // Arrange
    await abrirANova()
    preencherArroz()
    preencher('O que precisamos', 'a'.repeat(121))

    // Act
    registrar()

    // Assert
    expect(await screen.findByText('Use até 120 caracteres.')).toBeInTheDocument()
  })

  it('CA-6 · a quantidade acima de 100000 mostra "Informe uma quantidade até 100000."', async () => {
    // Arrange
    await abrirANova()
    preencherArroz()
    preencher('Quantidade', '100001')

    // Act
    registrar()

    // Assert
    expect(await screen.findByText('Informe uma quantidade até 100000.')).toBeInTheDocument()
  })

  it('CA-7 · "Precisamos até" tem a legenda da data-limite', async () => {
    // Act
    await abrirANova()

    // Assert
    expect(screen.getByLabelText('Precisamos até')).toHaveAccessibleDescription(
      'Depois dessa data a necessidade é encerrada.',
    )
  })

  it('CA-7 · com a data-limite, ela vai no envio', async () => {
    // Arrange
    const adaptador = await abrirANova(ALIMENTACAO, {
      [REGISTRO]: [{ status: 201, corpo: necessidade({ dataLimite: '2099-12-10' }) }],
      [ABERTAS]: [{ corpo: [] }],
    })
    preencherArroz()
    preencher('Precisamos até', '2099-12-10')

    // Act
    registrar()

    // Assert
    await screen.findByText('Necessidade registrada.')
    expect(corpoEnviado(adaptador, 'post')).toMatchObject({ dataLimite: '2099-12-10' })
  })

  it('CA-8 · a data-limite que já passou mostra "Escolha hoje ou uma data futura."', async () => {
    // Arrange
    const adaptador = await abrirANova()
    preencherArroz()
    preencher('Precisamos até', '2020-01-01')

    // Act
    registrar()

    // Assert
    expect(await screen.findByText('Escolha hoje ou uma data futura.')).toBeInTheDocument()
    expect(chamadasA(adaptador, REGISTRO)).toBe(0)
  })
})

describe('Necessidades', () => {
  it('CA-11 · abre nas "Abertas", com as quatro abas', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [INSTITUICAO], [ABERTAS]: [{ corpo: [necessidade()] }] })

    // Act
    renderizarRotas(rotas, '/instituicao/necessidades')

    // Assert
    const abas = await screen.findAllByRole('tab')
    expect(abas.map((aba) => aba.textContent)).toEqual([
      'Abertas',
      'Em andamento',
      'Atendidas',
      'Encerradas',
    ])
    expect(screen.getByRole('tab', { name: 'Abertas' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Arroz')).toBeInTheDocument()
  })

  it('CA-11 · trocar de aba busca as necessidades daquela situação', async () => {
    // Arrange
    await abrirALista('aberta', [], {
      'GET /necessidades?situacao=em-andamento': [
        { corpo: [necessidade({ descricao: 'Feijão', situacao: 'em-andamento' })] },
      ],
    })

    // Act
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Em andamento' }), { button: 0 })

    // Assert
    expect(await screen.findByText('Feijão')).toBeInTheDocument()
  })

  it('CA-12 · o item mostra o atendido, a categoria, a prioridade e a data-limite', async () => {
    // Act
    await abrirALista('em-andamento', [
      necessidade({
        situacao: 'em-andamento',
        atendido: 40,
        prioridade: 'media',
        dataLimite: '2026-12-10',
      }),
    ])

    // Assert
    const item = within((await screen.findByText('Arroz')).closest('li') as HTMLElement)
    expect(item.getByText('40 de 60 pacotes')).toBeInTheDocument()
    expect(item.getByText('Alimentos')).toBeInTheDocument()
    expect(item.getByText('Prioridade média')).toBeInTheDocument()
    expect(item.getByText('Até 10/12/2026')).toBeInTheDocument()
  })

  it('CA-13 · as abertas vazias mostram a mensagem e o botão "Nova necessidade"', async () => {
    // Act
    await abrirALista('aberta', [])

    // Assert
    expect(await screen.findByText('Nenhuma necessidade aqui.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nova necessidade' })).toBeInTheDocument()
  })

  it('CA-13 · as atendidas vazias mostram a mensagem, sem o botão', async () => {
    // Act
    await abrirALista('atendida', [])

    // Assert
    expect(await screen.findByText('Nenhuma necessidade aqui.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Nova necessidade' })).not.toBeInTheDocument()
  })

  it('CA-14 · as encerradas dizem por quem e quando foram encerradas', async () => {
    // Act
    await abrirALista('encerrada', [
      necessidade({
        situacao: 'encerrada',
        encerradaEm: '2026-12-09T15:00:00.000Z',
        motivoDoEncerramento: 'instituicao',
      }),
      necessidade({
        id: '0f1e2d3c-4b5a-4968-8776-655443322110',
        descricao: 'Feijão',
        situacao: 'encerrada',
        dataLimite: '2026-12-10',
        encerradaEm: '2026-12-11T03:01:00.000Z',
        motivoDoEncerramento: 'data-limite',
      }),
    ])

    // Assert
    expect(await screen.findByText('Encerrada pela instituição em 09/12/2026')).toBeInTheDocument()
    expect(screen.getByText('Encerrada pela data-limite em 11/12/2026')).toBeInTheDocument()
  })

  it('CA-17 · encerrar e confirmar mostra "Necessidade encerrada."', async () => {
    // Arrange
    const adaptador = await abrirALista('aberta', [necessidade()], {
      [`POST /necessidades/${ID}/encerramento`]: [{ status: 204 }],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Encerrar' }))
    const dialogo = await screen.findByRole('dialog')

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Encerrar necessidade' }))

    // Assert
    expect(await screen.findByText('Necessidade encerrada.')).toBeInTheDocument()
    expect(chamadasA(adaptador, `POST /necessidades/${ID}/encerramento`)).toBe(1)
  })

  it('CA-18 · a necessidade em andamento não tem "Editar" nem "Encerrar"', async () => {
    // Act
    await abrirALista('em-andamento', [necessidade({ situacao: 'em-andamento' })])

    // Assert
    await screen.findByText('Arroz')
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Encerrar' })).not.toBeInTheDocument()
  })
})

describe('Editar necessidade', () => {
  async function abrirAEdicao(atual = necessidade(), extras = {}) {
    const adaptador = rotear({
      'GET /auth/sessao': [INSTITUICAO],
      'GET /necessidades/frente': [ALIMENTACAO],
      [`GET /necessidades/${ID}`]: [{ corpo: atual }],
      ...extras,
    })
    renderizarRotas(rotas, `/instituicao/necessidades/${ID}/editar`)
    await screen.findByDisplayValue('Arroz')
    return adaptador
  }

  it('CA-15 · salvar a nova quantidade volta à lista com "Necessidade atualizada."', async () => {
    // Arrange
    const adaptador = await abrirAEdicao(necessidade(), {
      [`PUT /necessidades/${ID}`]: [{ corpo: necessidade({ quantidade: 80 }) }],
      [ABERTAS]: [{ corpo: [necessidade({ quantidade: 80 })] }],
    })
    preencher('Quantidade', '80')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(await screen.findByText('Necessidade atualizada.')).toBeInTheDocument()
    expect(await screen.findByText('0 de 80 pacotes')).toBeInTheDocument()
    expect(corpoEnviado(adaptador, 'put')).toMatchObject({ quantidade: 80 })
  })

  it('CA-16 · a quantidade menor que o já atendido mostra a mensagem e não envia', async () => {
    // Arrange
    const adaptador = await abrirAEdicao(necessidade({ atendido: 40 }))
    preencher('Quantidade', '30')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(
      await screen.findByText('A quantidade não pode ser menor que o já atendido (40 pacotes).'),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, `PUT /necessidades/${ID}`)).toBe(0)
  })

  it('CA-18 · aberta pela URL, a necessidade em andamento não mostra o formulário', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      'GET /necessidades/frente': [ALIMENTACAO],
      [`GET /necessidades/${ID}`]: [{ corpo: necessidade({ situacao: 'em-andamento' }) }],
    })

    // Act
    renderizarRotas(rotas, `/instituicao/necessidades/${ID}/editar`)

    // Assert
    expect(
      await screen.findByText('Só necessidades abertas podem ser alteradas.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
  })

  it('CA-19 · a necessidade de outra instituição mostra "Necessidade não encontrada."', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      'GET /necessidades/frente': [ALIMENTACAO],
      [`GET /necessidades/${ID}`]: [erro(404, 'Necessidade não encontrada.')],
    })

    // Act
    renderizarRotas(rotas, `/instituicao/necessidades/${ID}/editar`)

    // Assert
    expect(await screen.findByText('Necessidade não encontrada.')).toBeInTheDocument()
  })
})
