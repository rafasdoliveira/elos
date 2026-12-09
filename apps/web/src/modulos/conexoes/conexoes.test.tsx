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

  it('CA-7 · aceitar envia quanto atende e volta às propostas com o aviso', async () => {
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
