import { act, fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const INSTITUICAO = { corpo: { perfil: 'instituicao' } }
const DOADOR = { corpo: { perfil: 'empresa' } }
const DA_PROPOSTA = `GET /propostas/${ID}/mensagens`
const ENVIO = `POST /propostas/${ID}/mensagens`
const DA_OFERTA = `GET /ofertas/${ID}/mensagens`
const BLOQUEADA =
  'Mensagem não enviada: não compartilhe telefone, e-mail, CNPJ ou links. Combine só o dia e o horário.'

// 18:00 UTC são 15:00 em Fortaleza
function mensagem(dados: Record<string, unknown> = {}) {
  return {
    id: '8e4d2a0f-3c5b-4d9e-8f70-2b3c4d5e6f70',
    autor: 'doador',
    texto: 'Pode ser às 15h',
    enviadaEm: '2026-12-09T18:00:00.000Z',
    denunciada: false,
    removida: false,
    ...dados,
  }
}

function proposta(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    produto: 'Pão francês',
    categoria: 'alimentos',
    situacao: 'aceita',
    prazo: '2026-12-09T20:00:00.000Z',
    itens: 3,
    validade: '2026-12-10',
    distancia: 'Muito perto',
    necessidade: { descricao: 'Arroz', falta: 60, unidade: 'pacotes' },
    pontuacao: 97,
    componentes: [],
    enderecoDeRetirada: 'Rua Exemplo, 100',
    codigoDeRetirada: 'K7M2QX',
    ...dados,
  }
}

async function abrirAProposta(
  mensagens: unknown[] = [],
  extras: Record<string, { status?: number; corpo?: unknown }[]> = {},
  dados: Record<string, unknown> = {},
) {
  const adaptador = rotear({
    'GET /auth/sessao': [INSTITUICAO],
    [`GET /propostas/${ID}`]: [{ corpo: proposta(dados) }],
    [DA_PROPOSTA]: [{ corpo: mensagens }],
    ...extras,
  })
  renderizarRotas(rotas, `/instituicao/propostas/${ID}`)
  await screen.findByText('Pontuação 97 de 100')
  return adaptador
}

function escrever(texto: string) {
  fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: texto } })
}

describe('Conversa da instituição', () => {
  it('CA-1 · mostra o aviso, as mensagens com o autor e a hora, o campo e o botão', async () => {
    // Act
    await abrirAProposta([
      mensagem({ autor: 'instituicao', texto: 'Posso amanhã?' }),
      mensagem({ id: '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081' }),
    ])

    // Assert
    const conversa = screen.getByRole('region', { name: 'Combinar a retirada' })
    expect(
      within(conversa).getByText('Não se identifique: não diga o nome da organização nem o seu.'),
    ).toBeInTheDocument()
    expect(await within(conversa).findByText('Instituição · 09/12 15:00')).toBeInTheDocument()
    expect(within(conversa).getByText('Doador · 09/12 15:00')).toBeInTheDocument()
    expect(within(conversa).getByText('Pode ser às 15h')).toBeInTheDocument()
    expect(within(conversa).getByLabelText('Mensagem')).toBeInTheDocument()
    expect(within(conversa).getByRole('button', { name: 'Enviar' })).toBeInTheDocument()
  })

  it('CA-3 · sem mensagens, convida a combinar o dia e o horário', async () => {
    // Act
    await abrirAProposta()

    // Assert
    expect(
      await screen.findByText('Nenhuma mensagem ainda. Combine o dia e o horário da retirada.'),
    ).toBeInTheDocument()
  })

  it('CA-4 · enviar mostra a mensagem como da instituição e limpa o campo', async () => {
    // Arrange
    const enviada = mensagem({ autor: 'instituicao', texto: 'Posso buscar amanhã às 14h30?' })
    const adaptador = await abrirAProposta([], {
      [DA_PROPOSTA]: [{ corpo: [] }, { corpo: [enviada] }],
      [ENVIO]: [{ status: 201, corpo: enviada }],
    })
    escrever('Posso buscar amanhã às 14h30?')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))

    // Assert
    expect(await screen.findByText('Instituição · 09/12 15:00')).toBeInTheDocument()
    expect(screen.getByLabelText('Mensagem')).toHaveValue('')
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({
      texto: 'Posso buscar amanhã às 14h30?',
    })
  })

  it('CA-5 · a mensagem nova do outro lado aparece em até 10 segundos', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await abrirAProposta([], { [DA_PROPOSTA]: [{ corpo: [] }, { corpo: [mensagem()] }] })
      await screen.findByText('Nenhuma mensagem ainda. Combine o dia e o horário da retirada.')

      // Act
      await act(() => vi.advanceTimersByTimeAsync(10_000))

      // Assert
      expect(await screen.findByText('Pode ser às 15h')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([
    ['me liga no (85) 99876-5432'],
    ['contato@padaria.com.br'],
    ['12.345.678/0001-90'],
    ['https://exemplo.com'],
    ['padaria.com.br'],
  ])('CA-7 e CA-8 · "%s" é bloqueado no campo e nada é enviado', async (texto) => {
    // Arrange
    const adaptador = await abrirAProposta()
    escrever(texto)

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))

    // Assert
    expect(await screen.findByText(BLOQUEADA)).toBeInTheDocument()
    expect(chamadasA(adaptador, ENVIO)).toBe(0)
  })

  it.each([[''], ['   '], ['a'.repeat(501)]])(
    'CA-11 · vazio ou longo pede a mensagem e nada é enviado',
    async (texto) => {
      // Arrange
      const adaptador = await abrirAProposta()
      escrever(texto)

      // Act
      fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))

      // Assert
      expect(
        await screen.findByText('Escreva a mensagem, com até 500 caracteres.'),
      ).toBeInTheDocument()
      expect(chamadasA(adaptador, ENVIO)).toBe(0)
    },
  )

  it('CA-12 · a proposta pendente não mostra a conversa', async () => {
    // Act
    await abrirAProposta(
      [],
      {},
      {
        situacao: 'pendente',
        enderecoDeRetirada: undefined,
        codigoDeRetirada: undefined,
      },
    )

    // Assert
    expect(screen.queryByRole('region', { name: 'Combinar a retirada' })).not.toBeInTheDocument()
  })

  it('CA-13 · depois da retirada, a conversa some', async () => {
    // Act
    await abrirAProposta(
      [],
      {},
      {
        enderecoDeRetirada: undefined,
        codigoDeRetirada: undefined,
        retiradaEm: '2026-12-09T18:00:00.000Z',
      },
    )

    // Assert
    expect(screen.queryByRole('region', { name: 'Combinar a retirada' })).not.toBeInTheDocument()
  })
})

describe('Conversa do doador', () => {
  it('CA-2 · "Combinar a retirada" na oferta aceita leva à mesma conversa', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [DOADOR],
      'GET /ofertas': [
        {
          corpo: [
            {
              id: ID,
              produto: 'Pão francês',
              categoria: 'alimentos',
              validade: '2026-12-09',
              itens: 1,
              modo: 'moto',
              situacao: 'conectada',
            },
          ],
        },
      ],
      [DA_OFERTA]: [{ corpo: [mensagem({ autor: 'instituicao', texto: 'Posso amanhã?' })] }],
    })
    renderizarRotas(rotas, '/doador')

    // Act
    fireEvent.click(await screen.findByRole('link', { name: 'Combinar a retirada' }))

    // Assert
    const conversa = await screen.findByRole('region', { name: 'Combinar a retirada' })
    expect(await within(conversa).findByText('Posso amanhã?')).toBeInTheDocument()
    expect(
      within(conversa).getByText('Não se identifique: não diga o nome da organização nem o seu.'),
    ).toBeInTheDocument()
    expect(within(conversa).getByRole('button', { name: 'Enviar' })).toBeInTheDocument()
  })

  it('CA-12 · a api recusa a conversa e a tela mostra a mensagem', async () => {
    // Arrange
    const mensagemDaApi = 'Não há retirada a combinar para esta doação.'
    rotear({
      'GET /auth/sessao': [DOADOR],
      [DA_OFERTA]: [
        {
          status: 409,
          corpo: {
            status: 409,
            mensagem: mensagemDaApi,
            traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
          },
        },
      ],
    })

    // Act
    renderizarRotas(rotas, `/doador/ofertas/${ID}/retirada`)

    // Assert
    expect(await screen.findByText(mensagemDaApi)).toBeInTheDocument()
  })
})
