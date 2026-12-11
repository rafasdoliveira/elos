import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OUTRO = '8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70'
const INSTITUICAO = { corpo: { perfil: 'instituicao' } }
const LISTA = 'GET /propostas'
const DETALHE = `GET /propostas/${ID}`
const ACEITE = `POST /propostas/${ID}/aceite`
const RECUSA = `POST /propostas/${ID}/recusa`
// 20:00 UTC são 17:00 em Fortaleza
const PRAZO = '2026-12-09T20:00:00.000Z'

function naLista(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    produto: 'Pão francês',
    categoria: 'alimentos',
    situacao: 'pendente',
    prazo: PRAZO,
    ...dados,
  }
}

function detalhe(dados: Record<string, unknown> = {}) {
  return {
    ...naLista(),
    itens: 3,
    validade: '2026-12-10',
    distancia: 'Muito perto',
    necessidade: { descricao: 'Arroz', falta: 60, unidade: 'pacotes' },
    pontuacao: 97,
    componentes: [
      { nome: 'Prioridade', nota: 100, frase: 'Prioridade alta da necessidade' },
      { nome: 'Urgência', nota: 86, frase: 'A validade vence amanhã' },
      { nome: 'Proximidade', nota: 100, frase: 'Muito perto' },
      {
        nome: 'Equidade',
        nota: 100,
        frase: 'Nenhuma doação recebida ainda; 0 doações aceitas nos últimos 30 dias',
      },
    ],
    ...dados,
  }
}

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

async function abrirALista(lista: unknown[], extras = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [INSTITUICAO],
    [LISTA]: [{ corpo: lista }],
    ...extras,
  })
  renderizarRotas(rotas, '/instituicao/propostas')
  await screen.findByRole('heading', { name: 'Propostas' })
  return adaptador
}

async function abrirODetalhe(proposta = detalhe(), extras = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [INSTITUICAO],
    [DETALHE]: [{ corpo: proposta }],
    [LISTA]: [{ corpo: [] }],
    ...extras,
  })
  renderizarRotas(rotas, `/instituicao/propostas/${ID}`)
  await screen.findByText('Pontuação 97 de 100')
  return adaptador
}

function clicar(nome: string) {
  fireEvent.click(screen.getByRole('button', { name: nome }))
}

function informar(valor: string) {
  fireEvent.change(screen.getByLabelText('Quanto desta doação atende a necessidade? (pacotes)'), {
    target: { value: valor },
  })
}

describe('Lista de propostas', () => {
  it('CA-1 · mostra a pendente com o prazo e as respondidas abaixo, em "Respondidas"', async () => {
    // Arrange
    const lista = [naLista(), naLista({ id: OUTRO, produto: 'Feijão', situacao: 'expirada' })]

    // Act
    await abrirALista(lista)

    // Assert
    expect(await screen.findByText('Responda até 09/12/2026 17:00')).toBeInTheDocument()
    const respondidas = screen.getByRole('heading', { name: 'Respondidas' }).closest('section')
    expect(within(respondidas as HTMLElement).getByText('Prazo vencido')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Ver proposta' })).toHaveLength(2)
  })

  it('CA-2 · sem proposta, avisa que o e-mail chega quando houver', async () => {
    // Act
    await abrirALista([])

    // Assert
    expect(
      await screen.findByText(
        'Nenhuma proposta por enquanto. Avisamos por e-mail quando chegar uma.',
      ),
    ).toBeInTheDocument()
  })
})

describe('Painel da instituição', () => {
  it('CA-3 · o botão "Propostas" mostra quantas estão pendentes', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      [LISTA]: [{ corpo: [naLista(), naLista({ id: OUTRO }), naLista({ situacao: 'aceita' })] }],
    })

    // Act
    renderizarRotas(rotas, '/instituicao')

    // Assert
    expect(await screen.findByRole('link', { name: 'Propostas 2' })).toBeInTheDocument()
  })

  it('CA-3 · sem pendente, o contador não aparece', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      [LISTA]: [{ corpo: [naLista({ situacao: 'recusada' })] }],
    })

    // Act
    renderizarRotas(rotas, '/instituicao')

    // Assert
    expect(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Propostas' }),
    ).toBeInTheDocument()
  })
})

describe('Detalhe da proposta', () => {
  it('CA-4 · mostra o produto, os itens, a validade, a distância, a necessidade e o prazo', async () => {
    // Act
    await abrirODetalhe()

    // Assert
    for (const texto of [
      'Pão francês',
      '3 itens',
      'Validade 10/12/2026',
      'Muito perto',
      'Arroz · faltam 60 pacotes',
      'Responda até 09/12/2026 17:00',
    ]) {
      expect(screen.getByText(texto)).toBeInTheDocument()
    }
  })

  it('CA-5 · explica cada componente da pontuação com o número e a frase', async () => {
    // Act
    await abrirODetalhe()

    // Assert
    expect(
      screen.getByText(
        'Equidade · 100 · Nenhuma doação recebida ainda; 0 doações aceitas nos últimos 30 dias',
      ),
    ).toBeInTheDocument()
  })

  // Fica na proposta para a escolha entre entrega e retirada (SPEC-019, CA-1)
  it('CA-7 · aceitar envia quanto atende e mostra o aviso', async () => {
    // Arrange
    const adaptador = await abrirODetalhe(detalhe(), { [ACEITE]: [{ status: 204 }] })
    clicar('Aceitar')
    informar('60')

    // Act
    clicar('Confirmar aceite')

    // Assert
    expect(await screen.findByText('Proposta aceita.')).toBeInTheDocument()
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({ atendido: 60 })
  })

  it.each([[''], ['0'], ['-1'], ['61']])(
    'CA-9 · com "%s", o campo pede um número de 1 a 60 e nada é enviado',
    async (valor) => {
      // Arrange
      const adaptador = await abrirODetalhe(detalhe(), { [ACEITE]: [{ status: 204 }] })
      clicar('Aceitar')
      informar(valor)

      // Act
      clicar('Confirmar aceite')

      // Assert
      expect(await screen.findByText('Informe um número de 1 a 60.')).toBeInTheDocument()
      expect(chamadasA(adaptador, ACEITE)).toBe(0)
    },
  )

  it('CA-12 · recusar pede confirmação e volta às propostas com o aviso', async () => {
    // Arrange
    await abrirODetalhe(detalhe(), { [RECUSA]: [{ status: 204 }] })
    clicar('Recusar')

    // Act
    clicar('Recusar proposta')

    // Assert
    expect(
      await screen.findByText('Proposta recusada. A doação vai para outra instituição.'),
    ).toBeInTheDocument()
  })

  it('CA-14 · proposta respondida mostra a situação, sem "Aceitar" nem "Recusar"', async () => {
    // Act
    await abrirODetalhe(detalhe({ situacao: 'aceita' }))

    // Assert
    expect(screen.getByText('Aceita')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Recusar' })).not.toBeInTheDocument()
  })

  it('CA-15 · o prazo vencido com a tela aberta mostra a mensagem da api', async () => {
    // Arrange
    await abrirODetalhe(detalhe(), {
      [ACEITE]: [erro(409, 'Esta proposta não está mais aguardando resposta.')],
    })
    clicar('Aceitar')
    informar('10')

    // Act
    clicar('Confirmar aceite')

    // Assert
    expect(
      await screen.findByText('Esta proposta não está mais aguardando resposta.'),
    ).toBeInTheDocument()
  })
})

describe('Retirada (SPEC-012)', () => {
  it('CA-1 · a proposta aceita mostra o endereço, o código e o aviso', async () => {
    // Act
    await abrirODetalhe(
      detalhe({
        situacao: 'aceita',
        enderecoDeRetirada: 'Rua Exemplo, 100 · Centro · Fortaleza/CE',
        codigoDeRetirada: 'K7M2QX',
      }),
    )

    // Assert
    const retirada = screen.getByRole('region', { name: 'Retirada' })
    for (const texto of [
      'Busque no endereço: Rua Exemplo, 100 · Centro · Fortaleza/CE',
      'Mostre este código ao doador na retirada:',
      'K7M2QX',
      'Não é preciso se identificar: o código basta.',
    ]) {
      expect(within(retirada).getByText(texto)).toBeInTheDocument()
    }
  })

  it('CA-10 · depois da retirada, mostra só a data, sem endereço nem código', async () => {
    // Act
    await abrirODetalhe(detalhe({ situacao: 'aceita', retiradaEm: PRAZO }))

    // Assert
    const retirada = screen.getByRole('region', { name: 'Retirada' })
    expect(within(retirada).getByText('Retirada concluída em 09/12/2026 17:00')).toBeInTheDocument()
    expect(screen.queryByText(/Busque no endereço/)).not.toBeInTheDocument()
  })

  it('CA-11 · na lista, a proposta retirada mostra "Retirada concluída"', async () => {
    // Act
    await abrirALista([naLista({ situacao: 'aceita', retiradaEm: PRAZO })])

    // Assert
    expect(await screen.findByText('Retirada concluída')).toBeInTheDocument()
    expect(screen.queryByText('Aceita')).not.toBeInTheDocument()
  })
})

describe('Entrega ou retirada (SPEC-019)', () => {
  const COTACAO = `GET /propostas/${ID}/cotacao`
  const ENTREGA = `POST /propostas/${ID}/entrega`
  const ESCOLHA = `POST /propostas/${ID}/retirada/escolha`
  const COTADA = {
    disponivel: true,
    cotacao: '3c1f9e7d-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
    veiculo: 'moto',
    valorEmCentavos: 1308,
    prazoEmMinutos: 40,
  }
  const aceita = (dados: Record<string, unknown> = {}) => detalhe({ situacao: 'aceita', ...dados })

  it('CA-1 · a proposta aceita mostra a cotação e as duas escolhas, sem endereço nem código', async () => {
    // Act
    await abrirODetalhe(aceita(), { [COTACAO]: [{ corpo: COTADA }] })

    // Assert
    expect(
      await screen.findByText('Entrega de moto · R$ 13,08 · cerca de 40 min'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Como a doação chega?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pedir entrega' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vou buscar (retirada)' })).toBeInTheDocument()
    expect(screen.queryByText(/Busque no endereço/)).not.toBeInTheDocument()
  })

  it('CA-2 · a oferta refrigerada mostra o aviso e a retirada já escolhida', async () => {
    // Act
    await abrirODetalhe(
      aceita({
        chegada: 'retirada',
        semEntrega: 'refrigerado',
        enderecoDeRetirada: 'Rua Exemplo, 100',
        codigoDeRetirada: 'K7M2QX',
      }),
    )

    // Assert
    expect(screen.getByText('Item refrigerado: a entrega não é oferecida.')).toBeInTheDocument()
    expect(screen.getByText('K7M2QX')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pedir entrega' })).not.toBeInTheDocument()
  })

  it('CA-3 · sem os dados para a entrega, só a retirada, sem pedir cotação', async () => {
    // Act
    const adaptador = await abrirODetalhe(aceita({ semEntrega: 'dados' }))

    // Assert
    expect(
      screen.getByText('Esta doação não tem os dados para a entrega: só a retirada.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vou buscar (retirada)' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pedir entrega' })).not.toBeInTheDocument()
    expect(chamadasA(adaptador, `GET /propostas/${ID}/cotacao`)).toBe(0)
  })

  it('CA-4 · sem cotação, mostra a mensagem, "Tentar de novo" e a retirada', async () => {
    // Act
    await abrirODetalhe(aceita(), {
      [COTACAO]: [{ status: 503, corpo: { status: 503, mensagem: 'Erro', traceId: TRACE_ID } }],
    })

    // Assert
    expect(
      await screen.findByText(
        'Não foi possível cotar a entrega agora. Tente de novo ou escolha a retirada.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vou buscar (retirada)' })).toBeInTheDocument()
  })

  it('CA-5 · "Pedir entrega" abre o diálogo com o valor e o telefone de quem recebe', async () => {
    // Arrange
    await abrirODetalhe(aceita(), { [COTACAO]: [{ corpo: COTADA }] })
    await screen.findByRole('button', { name: 'Pedir entrega' })

    // Act
    clicar('Pedir entrega')

    // Assert
    const dialogo = await screen.findByRole('dialog', { name: 'Pedir a entrega?' })
    expect(within(dialogo).getByText('Valor: R$ 13,08 (pagamento simulado)')).toBeInTheDocument()
    expect(within(dialogo).getByLabelText('Telefone de quem recebe')).toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Confirmar entrega' })).toBeInTheDocument()
  })

  it('CA-6 · confirmar envia a cotação e o telefone', async () => {
    // Arrange
    const adaptador = await abrirODetalhe(aceita(), {
      [COTACAO]: [{ corpo: COTADA }],
      [ENTREGA]: [{ status: 204 }],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir entrega' }))
    fireEvent.change(await screen.findByLabelText('Telefone de quem recebe'), {
      target: { value: '(85) 90000-0002' },
    })

    // Act
    clicar('Confirmar entrega')

    // Assert
    await vi.waitFor(() => expect(chamadasA(adaptador, `POST /propostas/${ID}/entrega`)).toBe(1))
    const chamada = adaptador.mock.calls.find(
      ([config]) => config.url === `/propostas/${ID}/entrega`,
    )
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({
      cotacao: COTADA.cotacao,
      telefone: '(85) 90000-0002',
    })
  })

  it('CA-6 · a entrega pedida mostra o código, a situação e o valor, sem endereço nem código', async () => {
    // Act
    await abrirODetalhe(
      aceita({
        chegada: 'entrega',
        entrega: { codigo: 'ENT-7K2M', situacao: 'recebido', valorEmCentavos: 1308 },
      }),
    )

    // Assert
    expect(screen.getByRole('heading', { name: 'Entrega ENT-7K2M' })).toBeInTheDocument()
    expect(screen.getByText('Pedido recebido')).toBeInTheDocument()
    expect(screen.getByText('Valor: R$ 13,08 (pagamento simulado)')).toBeInTheDocument()
    expect(screen.queryByText(/Busque no endereço/)).not.toBeInTheDocument()
  })

  it('CA-7 · telefone sem DDD mostra "Informe um telefone com DDD." e nada é enviado', async () => {
    // Arrange
    const adaptador = await abrirODetalhe(aceita(), { [COTACAO]: [{ corpo: COTADA }] })
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir entrega' }))
    fireEvent.change(await screen.findByLabelText('Telefone de quem recebe'), {
      target: { value: '9000-0002' },
    })

    // Act
    clicar('Confirmar entrega')

    // Assert
    expect(await screen.findByText('Informe um telefone com DDD.')).toBeInTheDocument()
    expect(chamadasA(adaptador, `POST /propostas/${ID}/entrega`)).toBe(0)
  })

  it('CA-8 · a cotação vencida mostra a mensagem e a cotação nova', async () => {
    // Arrange
    await abrirODetalhe(aceita(), {
      [COTACAO]: [{ corpo: COTADA }, { corpo: { ...COTADA, valorEmCentavos: 1450 } }],
      [ENTREGA]: [
        {
          status: 409,
          corpo: {
            status: 409,
            mensagem: 'A cotação venceu. Confira o novo valor e confirme de novo.',
            traceId: TRACE_ID,
          },
        },
      ],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir entrega' }))
    fireEvent.change(await screen.findByLabelText('Telefone de quem recebe'), {
      target: { value: '(85) 90000-0002' },
    })

    // Act
    clicar('Confirmar entrega')

    // Assert
    expect(
      await screen.findByText('A cotação venceu. Confira o novo valor e confirme de novo.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Entrega de moto · R$ 14,50 · cerca de 40 min'),
    ).toBeInTheDocument()
  })

  it('CA-9 · "Vou buscar (retirada)" escolhe a retirada', async () => {
    // Arrange
    const adaptador = await abrirODetalhe(aceita(), {
      [COTACAO]: [{ corpo: COTADA }],
      [ESCOLHA]: [{ status: 204 }],
    })
    await screen.findByRole('button', { name: 'Pedir entrega' })

    // Act
    clicar('Vou buscar (retirada)')
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Vou buscar' }))

    // Assert
    await vi.waitFor(() =>
      expect(chamadasA(adaptador, `POST /propostas/${ID}/retirada/escolha`)).toBe(1),
    )
  })

  it('CA-14 · a entrega concluída mostra a data e a hora', async () => {
    // Act
    await abrirODetalhe(
      aceita({
        chegada: 'entrega',
        entrega: { codigo: 'ENT-7K2M', situacao: 'entregue', valorEmCentavos: 1308 },
        entregueEm: PRAZO,
      }),
    )

    // Assert
    expect(screen.getByText('Entrega concluída em 09/12/2026 17:00')).toBeInTheDocument()
  })
})

describe('Acompanhar a entrega (SPEC-025)', () => {
  const TROCA = `POST /propostas/${ID}/entrega/retirada`
  // 17:10 em Fortaleza
  const PROXIMA = '2026-12-09T20:10:00.000Z'

  afterEach(() => {
    vi.useRealTimers()
  })

  function comEntrega(entrega: Record<string, unknown> = {}, dados: Record<string, unknown> = {}) {
    return detalhe({
      situacao: 'aceita',
      chegada: 'entrega',
      entrega: {
        codigo: 'ENT-7K2M',
        situacao: 'recebido',
        valorEmCentavos: 1308,
        historico: [{ situacao: 'recebido', em: PRAZO }],
        ...entrega,
      },
      ...dados,
    })
  }

  function queFalhou(situacao: string, falha: Record<string, unknown> = {}) {
    return comEntrega({
      situacao,
      historico: [
        { situacao: 'recebido', em: PRAZO },
        { situacao, em: PRAZO },
      ],
      falha: { validadeVencida: false, podeTrocar: true, ...falha },
    })
  }

  function historico(): (string | null)[] {
    return within(screen.getByRole('list', { name: 'Histórico da entrega' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent)
  }

  it('CA-1 · mostra cada situação com a data e a hora de Fortaleza', async () => {
    // Act
    await abrirODetalhe(
      comEntrega({
        situacao: 'coletado',
        historico: [
          { situacao: 'recebido', em: PRAZO },
          { situacao: 'entregador-designado', em: '2026-12-09T20:02:00.000Z' },
          { situacao: 'coletado', em: '2026-12-09T20:12:00.000Z' },
        ],
      }),
    )

    // Assert
    expect(historico()).toEqual([
      'Pedido recebido 09/12/2026 17:00',
      'Entregador a caminho da coleta 09/12/2026 17:02',
      'Doação coletada 09/12/2026 17:12',
    ])
  })

  it('CA-2 · busca a situação de novo a cada 30 segundos', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const adaptador = await abrirODetalhe(comEntrega())

    // Act
    await vi.advanceTimersByTimeAsync(30_000)

    // Assert
    expect(chamadasA(adaptador, DETALHE)).toBe(2)
  })

  it('CA-2 · entregue, para de buscar', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const adaptador = await abrirODetalhe(
      comEntrega({ situacao: 'entregue' }, { entregueEm: PRAZO }),
    )

    // Act
    await vi.advanceTimersByTimeAsync(90_000)

    // Assert
    expect(chamadasA(adaptador, DETALHE)).toBe(1)
  })

  it('CA-4 · sem histórico, mostra a situação atual sem horário', async () => {
    // Act
    await abrirODetalhe(comEntrega({ historico: undefined }))

    // Assert
    expect(screen.getByText('Pedido recebido')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Histórico da entrega' })).not.toBeInTheDocument()
  })

  it('CA-5 · sem entregador, diz quando tenta de novo', async () => {
    // Act
    await abrirODetalhe(queFalhou('sem-entregador', { proximaTentativaEm: PROXIMA }))

    // Assert
    expect(
      screen.getByText('Sem entregador disponível. Vamos tentar de novo em 09/12/2026 17:10.'),
    ).toBeInTheDocument()
  })

  it('CA-6 · cancelada, diz que está fazendo um novo pedido', async () => {
    // Act
    await abrirODetalhe(queFalhou('cancelado', { proximaTentativaEm: PROXIMA }))

    // Assert
    expect(
      screen.getByText('O entregador cancelou a entrega. Estamos fazendo um novo pedido.'),
    ).toBeInTheDocument()
  })

  it('CA-8 · mostra o código novo e o histórico dos dois pedidos', async () => {
    // Act
    await abrirODetalhe(
      comEntrega({
        codigo: 'ENT-NVVA',
        historico: [
          { situacao: 'recebido', em: PRAZO },
          { situacao: 'cancelado', em: '2026-12-09T20:05:00.000Z' },
          { situacao: 'recebido', em: '2026-12-09T20:06:00.000Z' },
        ],
      }),
    )

    // Assert
    expect(screen.getByRole('heading', { name: 'Entrega ENT-NVVA' })).toBeInTheDocument()
    expect(historico()).toHaveLength(3)
  })

  it('CA-9 · a cotação mais cara mostra os dois valores e a próxima tentativa', async () => {
    // Act
    await abrirODetalhe(
      queFalhou('cancelado', {
        proximaTentativaEm: PROXIMA,
        novaCotacao: { valorEmCentavos: 1400, confirmadoEmCentavos: 1308 },
      }),
    )

    // Assert
    expect(
      screen.getByText(
        'A nova cotação saiu por R$ 14,00, acima dos R$ 13,08 que você confirmou. Vamos tentar de novo em 09/12/2026 17:10.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-12 · com a validade vencida, diz que não tenta mais', async () => {
    // Act
    await abrirODetalhe(queFalhou('cancelado', { validadeVencida: true, podeTrocar: false }))

    // Assert
    expect(
      screen.getByText('A validade da doação terminou. Não vamos tentar a entrega de novo.'),
    ).toBeInTheDocument()
  })

  it('CA-13 · sem próxima tentativa, mostra só a situação e a troca', async () => {
    // Act
    await abrirODetalhe(queFalhou('cancelado'))

    // Assert
    expect(screen.getByText('Entrega cancelada')).toBeInTheDocument()
    expect(screen.queryByText(/novo pedido|tentar de novo/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trocar para retirada' })).toBeInTheDocument()
  })

  it('CA-14 · confirmar a troca chama a api', async () => {
    // Arrange
    const adaptador = await abrirODetalhe(queFalhou('cancelado'), { [TROCA]: [{ status: 204 }] })
    clicar('Trocar para retirada')
    const dialogo = await screen.findByRole('dialog', { name: 'Trocar a entrega pela retirada?' })
    expect(
      within(dialogo).getByText('Você busca a doação no endereço do doador.'),
    ).toBeInTheDocument()

    // Act
    clicar('Confirmar troca')

    // Assert
    await vi.waitFor(() => expect(chamadasA(adaptador, TROCA)).toBe(1))
  })

  it('CA-14 · "Voltar" fecha o diálogo sem trocar', async () => {
    // Arrange
    const adaptador = await abrirODetalhe(queFalhou('cancelado'))
    clicar('Trocar para retirada')
    await screen.findByRole('dialog')

    // Act
    clicar('Voltar')

    // Assert
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(chamadasA(adaptador, TROCA)).toBe(0)
  })

  it('CA-15 · quando a troca não vale, o botão não aparece', async () => {
    // Act
    await abrirODetalhe(queFalhou('cancelado', { podeTrocar: false }))

    // Assert
    expect(screen.queryByRole('button', { name: 'Trocar para retirada' })).not.toBeInTheDocument()
  })

  it('CA-15 · a recusa da api mostra a mensagem', async () => {
    // Arrange
    await abrirODetalhe(queFalhou('cancelado'), {
      [TROCA]: [erro(409, 'A entrega não pode mais ser trocada. Atualize a página.')],
    })
    clicar('Trocar para retirada')
    await screen.findByRole('dialog')

    // Act
    clicar('Confirmar troca')

    // Assert
    expect(
      await screen.findByText('A entrega não pode mais ser trocada. Atualize a página.'),
    ).toBeInTheDocument()
  })

  describe('Decidir e encerrar a entrega que falha (SPEC-026)', () => {
    const VALOR = `POST /propostas/${ID}/entrega/valor`
    const DESISTENCIA = `POST /propostas/${ID}/desistencia`

    function maisCara(valorEmCentavos = 1400) {
      return queFalhou('cancelado', {
        proximaTentativaEm: PROXIMA,
        novaCotacao: { valorEmCentavos, confirmadoEmCentavos: 1308 },
      })
    }

    function devolvida(motivoDaDevolucao: string) {
      return detalhe({ situacao: 'devolvida', motivoDaDevolucao })
    }

    it('CA-1 · com a entrega mais cara, mostra as três saídas', async () => {
      // Act
      await abrirODetalhe(maisCara())

      // Assert
      for (const nome of ['Confirmar R$ 14,00', 'Trocar para retirada', 'Desistir da doação']) {
        expect(screen.getByRole('button', { name: nome })).toBeInTheDocument()
      }
    })

    it('CA-2 · confirmar envia o valor que está na tela', async () => {
      // Arrange
      const adaptador = await abrirODetalhe(maisCara(), { [VALOR]: [{ status: 204 }] })

      // Act
      clicar('Confirmar R$ 14,00')

      // Assert
      await vi.waitFor(() => expect(chamadasA(adaptador, VALOR)).toBe(1))
      const [enviada] =
        adaptador.mock.calls.find(([config]) => config.url?.endsWith('/valor')) ?? []
      expect(JSON.parse(String(enviada?.data))).toEqual({ valorEmCentavos: 1400 })
    })

    it('CA-3 · se o valor mudou, mostra a mensagem e o valor atual', async () => {
      // Arrange
      await abrirODetalhe(maisCara(), {
        [DETALHE]: [{ corpo: maisCara() }, { corpo: maisCara(1500) }],
        [VALOR]: [erro(409, 'O valor da entrega mudou. Confira o novo valor.')],
      })

      // Act
      clicar('Confirmar R$ 14,00')

      // Assert
      expect(await screen.findByRole('button', { name: 'Confirmar R$ 15,00' })).toBeInTheDocument()
      expect(
        screen.getByText('O valor da entrega mudou. Confira o novo valor.'),
      ).toBeInTheDocument()
    })

    it('CA-5 · sem a cotação mais cara, só a troca aparece', async () => {
      // Act
      await abrirODetalhe(queFalhou('cancelado', { proximaTentativaEm: PROXIMA }))

      // Assert
      expect(screen.queryByRole('button', { name: /^Confirmar R/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Desistir da doação' })).not.toBeInTheDocument()
    })

    it('CA-7 · na lista, pede a confirmação do novo valor e entra no contador', async () => {
      // Act
      await abrirALista([naLista({ situacao: 'aceita', aguardaValor: true })])

      // Assert
      expect(await screen.findByText('Confirme o novo valor da entrega')).toBeInTheDocument()
      expect(screen.getByLabelText('1 aguardando resposta')).toBeInTheDocument()
    })

    it('CA-8 · desistir pede confirmação e vai à lista com o aviso', async () => {
      // Arrange
      await abrirODetalhe(maisCara(), {
        [DETALHE]: [{ corpo: maisCara() }, { corpo: devolvida('desistencia') }],
        [DESISTENCIA]: [{ status: 204 }],
      })
      clicar('Desistir da doação')
      const dialogo = await screen.findByRole('dialog', { name: 'Desistir da doação?' })
      expect(
        within(dialogo).getByText(
          'Ela vai para outra instituição, e isso não reduz a sua pontuação.',
        ),
      ).toBeInTheDocument()

      // Act
      clicar('Confirmar desistência')

      // Assert
      expect(
        await screen.findByText('Você desistiu da doação. Ela vai para outra instituição.'),
      ).toBeInTheDocument()
    })

    it('CA-8 · "Voltar" fecha o diálogo sem desistir', async () => {
      // Arrange
      const adaptador = await abrirODetalhe(maisCara())
      clicar('Desistir da doação')
      await screen.findByRole('dialog')

      // Act
      clicar('Voltar')

      // Assert
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(chamadasA(adaptador, DESISTENCIA)).toBe(0)
    })

    it('CA-10 · mostra até quando a entrega pode sair', async () => {
      // Act
      await abrirODetalhe(queFalhou('cancelado', { esperaAte: PROXIMA }))

      // Assert
      expect(
        screen.getByText(
          'Se a entrega não sair até 09/12/2026 17:10, a doação passa para outra instituição.',
        ),
      ).toBeInTheDocument()
    })

    it.each([
      [
        'prazo',
        'A entrega não saiu a tempo, e a doação passou para outra instituição. Isso não reduz a sua pontuação.',
      ],
      [
        'validade',
        'A validade da doação terminou antes da entrega. Isso não reduz a sua pontuação.',
      ],
      ['desistencia', 'Você desistiu desta doação.'],
    ])('CA-20 · devolvida por %s, o detalhe diz o porquê', async (motivo, frase) => {
      // Act
      await abrirODetalhe(devolvida(motivo))

      // Assert
      expect(screen.getByText(frase)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Trocar para retirada' })).not.toBeInTheDocument()
    })

    it.each([
      ['prazo', 'Passou para outra instituição'],
      ['validade', 'Validade vencida'],
      ['desistencia', 'Você desistiu'],
    ])('CA-20 · devolvida por %s, a lista mostra o rótulo', async (motivo, rotulo) => {
      // Act
      await abrirALista([naLista({ situacao: 'devolvida', motivoDaDevolucao: motivo })])

      // Assert
      expect(await screen.findByText(rotulo)).toBeInTheDocument()
    })

    it('CA-21 · entregue, diz quanto somou à necessidade', async () => {
      // Act
      await abrirODetalhe(
        comEntrega({ situacao: 'entregue' }, { entregueEm: PRAZO, quantidadeAceita: 40 }),
      )

      // Assert
      expect(screen.getByText('Necessidade atualizada: 40 pacotes de Arroz.')).toBeInTheDocument()
    })
  })
})
