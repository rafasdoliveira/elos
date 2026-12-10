import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const DO_DOADOR = '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081'
const DA_INSTITUICAO = 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192'
const CONVERSA = `GET /propostas/${ID}/mensagens`
const DENUNCIA = `POST /propostas/${ID}/mensagens/${DO_DOADOR}/denuncia`

function mensagem(id: string, autor: string, texto: string, marcas = {}) {
  return {
    id,
    autor,
    texto,
    enviadaEm: '2026-12-09T18:00:00.000Z',
    denunciada: false,
    removida: false,
    ...marcas,
  }
}

const CONVERSA_PADRAO = [
  mensagem(DO_DOADOR, 'doador', 'Sou da Padaria Exemplo'),
  mensagem(DA_INSTITUICAO, 'instituicao', 'Pode ser às 15h?'),
]

function proposta() {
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
  }
}

async function abrir(
  extras: Record<string, { status?: number; corpo?: unknown }[]> = {},
  esperado = 'Sou da Padaria Exemplo',
) {
  const adaptador = rotear({
    'GET /auth/sessao': [{ corpo: { perfil: 'instituicao' } }],
    [`GET /propostas/${ID}`]: [{ corpo: proposta() }],
    [CONVERSA]: [{ corpo: CONVERSA_PADRAO }],
    ...extras,
  })
  renderizarRotas(rotas, `/instituicao/propostas/${ID}`)
  await screen.findByText(esperado)
  return adaptador
}

function itemDa(texto: string): HTMLElement {
  const item = screen.getByText(texto).closest('li')
  if (!item) throw new Error(`Mensagem "${texto}" fora de um item da lista`)
  return item
}

function abrirODialogo() {
  fireEvent.click(
    within(itemDa('Sou da Padaria Exemplo')).getByRole('button', { name: 'Denunciar' }),
  )
}

function enviar() {
  fireEvent.click(screen.getByRole('button', { name: 'Enviar denúncia' }))
}

describe('Denunciar uma mensagem (SPEC-022)', () => {
  it('CA-1 · envia o motivo e o comentário e a mensagem passa a mostrar "Denunciada"', async () => {
    // Arrange
    const adaptador = await abrir({
      [CONVERSA]: [
        { corpo: CONVERSA_PADRAO },
        {
          corpo: [
            mensagem(DO_DOADOR, 'doador', 'Sou da Padaria Exemplo', { denunciada: true }),
            CONVERSA_PADRAO[1],
          ],
        },
      ],
      [DENUNCIA]: [{ status: 201 }],
    })
    abrirODialogo()
    fireEvent.click(screen.getByRole('radio', { name: 'Tenta revelar quem é' }))
    fireEvent.change(screen.getByLabelText('Comentário (opcional)'), {
      target: { value: 'Disse o nome.' },
    })

    // Act
    enviar()

    // Assert
    expect(
      await screen.findByText('Denúncia enviada. A administração vai analisar.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      await within(itemDa('Sou da Padaria Exemplo')).findByText('Denunciada'),
    ).toBeInTheDocument()
    const chamada = adaptador.mock.calls.find(([config]) =>
      String(config.url).endsWith('/denuncia'),
    )
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({
      motivo: 'identificacao',
      comentario: 'Disse o nome.',
    })
  })

  it('CA-2 · só a mensagem da outra parte tem o botão "Denunciar"', async () => {
    // Act
    await abrir()

    // Assert
    expect(
      within(itemDa('Sou da Padaria Exemplo')).getByRole('button', { name: 'Denunciar' }),
    ).toBeInTheDocument()
    expect(
      within(itemDa('Pode ser às 15h?')).queryByRole('button', { name: 'Denunciar' }),
    ).not.toBeInTheDocument()
  })

  it('CA-3 · sem motivo, mostra "Escolha o motivo." e não envia', async () => {
    // Arrange
    const adaptador = await abrir()
    abrirODialogo()

    // Act
    enviar()

    // Assert
    expect(await screen.findByText('Escolha o motivo.')).toBeInTheDocument()
    expect(chamadasA(adaptador, DENUNCIA)).toBe(0)
  })

  it('CA-3 · o comentário com mais de 500 caracteres mostra a regra e não envia', async () => {
    // Arrange
    const adaptador = await abrir()
    abrirODialogo()
    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }))
    fireEvent.change(screen.getByLabelText('Comentário (opcional)'), {
      target: { value: 'a'.repeat(501) },
    })

    // Act
    enviar()

    // Assert
    expect(
      await screen.findByText('Escreva o comentário com até 500 caracteres.'),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, DENUNCIA)).toBe(0)
  })

  it('CA-4 · a recusa da api aparece no diálogo', async () => {
    // Arrange
    await abrir({
      [DENUNCIA]: [
        {
          status: 409,
          corpo: {
            status: 409,
            mensagem: 'Você já denunciou esta mensagem.',
            traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
          },
        },
      ],
    })
    abrirODialogo()
    fireEvent.click(screen.getByRole('radio', { name: 'Outro' }))

    // Act
    enviar()

    // Assert
    expect(
      await within(screen.getByRole('dialog')).findByText('Você já denunciou esta mensagem.'),
    ).toBeInTheDocument()
  })

  it('CA-10 · a mensagem removida mostra o aviso da moderação, sem botão', async () => {
    // Act
    await abrir(
      {
        [CONVERSA]: [
          {
            corpo: [mensagem(DO_DOADOR, 'doador', '', { removida: true }), CONVERSA_PADRAO[1]],
          },
        ],
      },
      'Mensagem removida pela moderação.',
    )

    // Assert
    const removida = itemDa('Mensagem removida pela moderação.')
    expect(within(removida).queryByRole('button', { name: 'Denunciar' })).not.toBeInTheDocument()
  })
})
