import { screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const DOADOR = { corpo: { perfil: 'empresa' } }
const OFERTA = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OUTRA = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const LISTA = 'GET /ofertas/chegadas'
const DETALHE = `GET /ofertas/${OFERTA}/entrega`

function naLista(dados: Record<string, unknown> = {}) {
  return {
    oferta: OFERTA,
    produto: 'Pão francês',
    forma: 'entrega',
    codigo: 'ENT-K7Q2',
    situacao: 'entregador-designado',
    ...dados,
  }
}

function entrega(dados: Record<string, unknown> = {}) {
  return {
    oferta: OFERTA,
    produto: 'Pão francês',
    codigo: 'ENT-K7Q2',
    situacao: 'entregador-designado',
    // 10/12/2026 10:10 em Fortaleza
    coletaPrevistaEm: '2026-12-10T13:10:00.000Z',
    historico: [
      { situacao: 'recebido', em: '2026-12-10T12:58:00.000Z' },
      { situacao: 'entregador-designado', em: '2026-12-10T13:00:00.000Z' },
    ],
    ...dados,
  }
}

async function abrirALista(linhas: object[]) {
  rotear({ 'GET /auth/sessao': [DOADOR], [LISTA]: [{ corpo: linhas }] })
  renderizarRotas(rotas, '/doador/entregas')
  await screen.findByRole('heading', { name: 'Entregas e retiradas' })
}

async function lista() {
  return within(await screen.findByRole('list', { name: 'Entregas e retiradas' }))
}

async function abrirAEntrega(corpo: object) {
  const adaptador = rotear({ 'GET /auth/sessao': [DOADOR], [DETALHE]: [{ corpo }] })
  renderizarRotas(rotas, `/doador/ofertas/${OFERTA}/entrega`)
  await screen.findByText('Pão francês')
  return adaptador
}

describe('Entregas e retiradas (SPEC-028)', () => {
  it('CA-4 · mostra uma linha por oferta, com o produto, a forma e a situação', async () => {
    // Act
    await abrirALista([
      naLista(),
      naLista({ oferta: OUTRA, produto: 'Arroz', forma: 'retirada', codigo: undefined }),
    ])

    // Assert
    const linhas = (await lista()).getAllByRole('listitem').map((linha) => linha.textContent)
    expect(linhas).toEqual([
      expect.stringMatching(/Pão francês.*Entrega ENT-K7Q2.*Entregador a caminho da coleta/),
      expect.stringMatching(/Arroz.*Retirada/),
    ])
  })

  it.each([
    ['recebido', 'Pedido recebido'],
    ['coletado', 'Doação coletada'],
    ['a-caminho-da-entrega', 'A caminho da instituição'],
    ['entregue', 'Entregue'],
    ['sem-entregador', 'Sem entregador disponível'],
    ['cancelado', 'Entrega cancelada'],
  ])('CA-4 · a situação %s aparece como "%s"', async (situacao, rotulo) => {
    // Act
    await abrirALista([naLista({ situacao })])

    // Assert
    expect((await lista()).getByText(rotulo)).toBeInTheDocument()
  })

  it('CA-5 · a linha da entrega leva à entrega da oferta', async () => {
    // Act
    await abrirALista([naLista()])

    // Assert
    expect((await lista()).getByRole('link', { name: /Pão francês/ })).toHaveAttribute(
      'href',
      `/doador/ofertas/${OFERTA}/entrega`,
    )
  })

  it('CA-5 · a linha da retirada leva à tela da retirada', async () => {
    // Act
    await abrirALista([naLista({ forma: 'retirada', codigo: undefined, situacao: undefined })])

    // Assert
    expect((await lista()).getByRole('link', { name: /Pão francês/ })).toHaveAttribute(
      'href',
      `/doador/ofertas/${OFERTA}/retirada`,
    )
  })

  it('CA-6 · sem nenhuma, diz que elas aparecem depois do aceite', async () => {
    // Act
    await abrirALista([])

    // Assert
    expect(
      await screen.findByText(
        'Nenhuma entrega ou retirada ainda. Elas aparecem aqui depois que uma instituição aceita a sua doação.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-15 · a linha da proposta devolvida mostra "Não vai mais acontecer"', async () => {
    // Act
    await abrirALista([naLista({ codigo: undefined, naoVaiAcontecer: true })])

    // Assert
    expect((await lista()).getByText('Não vai mais acontecer')).toBeVisible()
  })
})

describe('A entrega da oferta (SPEC-028, tela 3.5)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('CA-7 · mostra o código, o aviso para conferir, o destino anônimo e a previsão em Fortaleza', async () => {
    // Act
    await abrirAEntrega(entrega())

    // Assert
    expect(screen.getByRole('heading', { name: 'Entrega ENT-K7Q2' })).toBeInTheDocument()
    expect(screen.getByText('Confira este código com o entregador.')).toBeInTheDocument()
    expect(screen.getByText('Destino: Instituição atendida pelo Elos')).toBeInTheDocument()
    expect(
      screen.getByText('Previsão de chegada do entregador: 10/12/2026 10:10'),
    ).toBeInTheDocument()
  })

  it('CA-8 · em recebido, mostra que procura um entregador no lugar da previsão', async () => {
    // Act
    await abrirAEntrega(entrega({ situacao: 'recebido', coletaPrevistaEm: undefined }))

    // Assert
    expect(screen.getByText('Procurando um entregador.')).toBeInTheDocument()
    expect(screen.queryByText(/Previsão de chegada/)).not.toBeInTheDocument()
  })

  it('CA-8 · em coletado, a previsão não aparece', async () => {
    // Act
    await abrirAEntrega(entrega({ situacao: 'coletado', coletaPrevistaEm: undefined }))

    // Assert
    expect(screen.queryByText(/Previsão de chegada/)).not.toBeInTheDocument()
    expect(screen.queryByText('Procurando um entregador.')).not.toBeInTheDocument()
  })

  it('CA-9 · mostra o histórico do mais antigo ao mais novo, com a data e a hora de Fortaleza', async () => {
    // Act
    await abrirAEntrega(
      entrega({
        situacao: 'recebido',
        coletaPrevistaEm: undefined,
        historico: [
          { situacao: 'recebido', em: '2026-12-10T12:58:00.000Z' },
          { situacao: 'cancelado', em: '2026-12-10T13:05:00.000Z' },
          { situacao: 'recebido', em: '2026-12-10T13:06:00.000Z' },
        ],
      }),
    )

    // Assert
    const lista = screen.getByRole('list', { name: 'Histórico da entrega' })
    expect(
      within(lista)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Pedido recebido 10/12/2026 09:58',
      'Entrega cancelada 10/12/2026 10:05',
      'Pedido recebido 10/12/2026 10:06',
    ])
  })

  it('CA-10 · busca a entrega de novo a cada 30 segundos', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const adaptador = await abrirAEntrega(entrega())

    // Act
    await vi.advanceTimersByTimeAsync(30_000)

    // Assert
    expect(chamadasA(adaptador, DETALHE)).toBe(2)
  })

  it('CA-10 · durante uma nova tentativa, continua buscando', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const adaptador = await abrirAEntrega(
      entrega({ situacao: 'cancelado', coletaPrevistaEm: undefined }),
    )

    // Act
    await vi.advanceTimersByTimeAsync(30_000)

    // Assert
    expect(chamadasA(adaptador, DETALHE)).toBe(2)
  })

  it.each([
    ['entregue', { situacao: 'entregue', entregueEm: '2026-12-10T14:05:00.000Z' }],
    ['trocada pela retirada', { situacao: 'cancelado', fim: 'retirada' }],
    ['devolvida', { situacao: 'cancelado', codigo: undefined, fim: 'prazo' }],
  ])('CA-10 · %s, para de buscar', async (_caso, dados) => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const adaptador = await abrirAEntrega(entrega({ coletaPrevistaEm: undefined, ...dados }))

    // Act
    await vi.advanceTimersByTimeAsync(90_000)

    // Assert
    expect(chamadasA(adaptador, DETALHE)).toBe(1)
  })

  it('CA-11 · entregue, agradece com a data e a hora da entrega', async () => {
    // Act
    await abrirAEntrega(
      entrega({
        situacao: 'entregue',
        coletaPrevistaEm: undefined,
        // 10/12/2026 11:05 em Fortaleza
        entregueEm: '2026-12-10T14:05:00.000Z',
      }),
    )

    // Assert
    expect(
      screen.getByText('Entregue em 10/12/2026 11:05. Obrigado pela doação!'),
    ).toBeInTheDocument()
  })

  it('CA-12 · cancelada pelo entregador, avisa que outro entregador está sendo chamado', async () => {
    // Act
    await abrirAEntrega(entrega({ situacao: 'cancelado', coletaPrevistaEm: undefined }))

    // Assert
    expect(
      screen.getByText(
        'O entregador cancelou a coleta. Estamos chamando outro entregador, com um código novo.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-12 · com o novo pedido feito, mostra o código novo e a situação dele', async () => {
    // Act
    await abrirAEntrega(
      entrega({ codigo: 'ENT-NVVA', situacao: 'recebido', coletaPrevistaEm: undefined }),
    )

    // Assert
    expect(screen.getByRole('heading', { name: 'Entrega ENT-NVVA' })).toBeInTheDocument()
    expect(screen.getByText('Procurando um entregador.')).toBeInTheDocument()
  })

  it('CA-13 · sem entregador, mostra quando a próxima tentativa acontece', async () => {
    // Act
    await abrirAEntrega(
      entrega({
        situacao: 'sem-entregador',
        coletaPrevistaEm: undefined,
        proximaTentativaEm: '2026-12-10T13:20:00.000Z',
      }),
    )

    // Assert
    expect(
      screen.getByText('Ainda sem entregador. Vamos tentar de novo em 10/12/2026 10:20.'),
    ).toBeInTheDocument()
  })

  it('CA-14 · trocada pela retirada, avisa que o entregador não vem e leva à retirada', async () => {
    // Act
    await abrirAEntrega(
      entrega({ situacao: 'cancelado', coletaPrevistaEm: undefined, fim: 'retirada' }),
    )

    // Assert
    expect(
      screen.getByText(
        'A entrega foi trocada pela retirada: o entregador não vem mais. Quem buscar a doação vai informar o código de retirada.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver a retirada' })).toHaveAttribute(
      'href',
      `/doador/ofertas/${OFERTA}/retirada`,
    )
  })

  it.each(['prazo', 'desistencia'])(
    'CA-15 · devolvida pelo motivo %s, avisa que a doação volta a ficar disponível, sem código nem previsão',
    async (fim) => {
      // Act
      await abrirAEntrega(
        entrega({
          situacao: 'sem-entregador',
          codigo: undefined,
          coletaPrevistaEm: undefined,
          fim,
        }),
      )

      // Assert
      expect(
        screen.getByText(
          'Esta entrega não vai mais acontecer: o entregador não vem. A doação volta a ficar disponível para outra instituição.',
        ),
      ).toBeInTheDocument()
      expect(screen.queryByText(/ENT-/)).not.toBeInTheDocument()
      expect(screen.queryByText('Confira este código com o entregador.')).not.toBeInTheDocument()
    },
  )

  it('CA-15 · devolvida pela validade, avisa que a validade terminou', async () => {
    // Act
    await abrirAEntrega(
      entrega({
        situacao: 'sem-entregador',
        codigo: undefined,
        coletaPrevistaEm: undefined,
        fim: 'validade',
      }),
    )

    // Assert
    expect(
      screen.getByText('Esta entrega não vai mais acontecer: a validade da doação terminou.'),
    ).toBeInTheDocument()
  })

  it('CA-21 · em entregador-designado sem previsão gravada, mostra a situação sem a previsão', async () => {
    // Act
    await abrirAEntrega(entrega({ coletaPrevistaEm: undefined }))

    // Assert
    expect(screen.getAllByText('Entregador a caminho da coleta').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Previsão de chegada/)).not.toBeInTheDocument()
  })
})
