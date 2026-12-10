import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const ADMIN = { corpo: { perfil: 'admin' } }
const ID = 'b1704d3c-6f8e-4a2b-9ca3-5e6f708192a3'
const DENUNCIADA = '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081'
const RESPOSTA = 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192'
const ABERTAS = 'GET /denuncias?situacao=aberta'
const ENCERRADAS = 'GET /denuncias?situacao=encerrada'
const DETALHE = `GET /denuncias/${ID}`
const ENCERRAR = `POST /denuncias/${ID}/encerramento`

// 18:05 UTC são 15:05 em Fortaleza
function denuncia(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    criadaEm: '2026-12-09T18:05:00.000Z',
    motivo: 'identificacao',
    denunciante: 'instituicao',
    trecho: 'Sou da Padaria Exemplo',
    conexao: '7D3C1F9E',
    encerramento: null,
    ...dados,
  }
}

const ENCERRAMENTO = {
  resultado: 'procedente',
  observacao: 'Disse o nome da padaria.',
  email: 'admin@exemplo.org',
  em: '2026-12-09T19:00:00.000Z',
}

function detalhe(dados: Record<string, unknown> = {}) {
  return {
    ...denuncia(),
    comentario: 'Disse o nome.',
    mensagemId: DENUNCIADA,
    conversa: [
      {
        id: DENUNCIADA,
        autor: 'doador',
        texto: 'Sou da Padaria Exemplo',
        enviadaEm: '2026-12-09T18:00:00.000Z',
        denunciada: true,
        removida: false,
      },
      {
        id: RESPOSTA,
        autor: 'instituicao',
        texto: 'Pode ser às 15h?',
        enviadaEm: '2026-12-09T18:01:00.000Z',
        denunciada: false,
        removida: false,
      },
    ],
    ...dados,
  }
}

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: '4bf92f3577b34da6a3ce929d0e0e4736' } }
}

async function abrirODetalhe(extras: Record<string, unknown> = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [ADMIN],
    [DETALHE]: [{ corpo: detalhe() }],
    ...extras,
  })
  renderizarRotas(rotas, `/admin/denuncias/${ID}`)
  await screen.findByRole('region', { name: 'Conversa' })
  return adaptador
}

function encerrarCom(resultado: string, observacao: string) {
  if (resultado) fireEvent.click(screen.getByRole('radio', { name: resultado }))
  fireEvent.change(screen.getByLabelText('Observação'), { target: { value: observacao } })
  fireEvent.click(screen.getByRole('button', { name: 'Encerrar denúncia' }))
}

describe('Denúncias (SPEC-022)', () => {
  it('CA-6 · o item "Denúncias" abre a lista das abertas com o que cada uma traz', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [] }],
      'GET /impacto': [{ status: 500, corpo: {} }],
      [ABERTAS]: [{ corpo: [denuncia()] }],
    })
    renderizarRotas(rotas, '/admin')

    // Act
    fireEvent.click(await screen.findByRole('link', { name: 'Denúncias' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Denúncias' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Abertas' })).toHaveAttribute('aria-selected', 'true')
    const item = (await screen.findByText('Sou da Padaria Exemplo')).closest('li')
    for (const texto of [
      '09/12/2026 15:05',
      'Tenta revelar quem é',
      'Denunciada por: Instituição',
      'Conexão 7D3C1F9E',
    ]) {
      expect(within(item as HTMLElement).getByText(texto)).toBeInTheDocument()
    }
  })

  it('CA-7 · sem abertas, avisa "Nenhuma denúncia aberta."', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [ADMIN], [ABERTAS]: [{ corpo: [] }] })

    // Act
    renderizarRotas(rotas, '/admin/denuncias')

    // Assert
    expect(await screen.findByText('Nenhuma denúncia aberta.')).toBeInTheDocument()
  })

  it('CA-7 · sem encerradas, avisa "Nenhuma denúncia encerrada."', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [ADMIN], [ENCERRADAS]: [{ corpo: [] }] })

    // Act
    renderizarRotas(rotas, '/admin/denuncias?aba=encerradas')

    // Assert
    expect(await screen.findByText('Nenhuma denúncia encerrada.')).toBeInTheDocument()
  })

  it('CA-8 · o detalhe mostra o motivo, o comentário e a conversa com a denunciada marcada', async () => {
    // Act
    await abrirODetalhe()

    // Assert
    expect(screen.getByText('Tenta revelar quem é')).toBeInTheDocument()
    expect(screen.getByText('Disse o nome.')).toBeInTheDocument()
    const conversa = screen.getByRole('region', { name: 'Conversa' })
    expect(within(conversa).getByText('Doador · 09/12 15:00')).toBeInTheDocument()
    expect(within(conversa).getByText('Instituição · 09/12 15:01')).toBeInTheDocument()
    const denunciada = within(conversa).getByText('Sou da Padaria Exemplo').closest('li')
    expect(within(denunciada as HTMLElement).getByText('Mensagem denunciada')).toBeInTheDocument()
  })

  it('CA-8 · sem comentário, mostra "Sem comentário."', async () => {
    // Act
    await abrirODetalhe({ [DETALHE]: [{ corpo: detalhe({ comentario: null }) }] })

    // Assert
    expect(screen.getByText('Sem comentário.')).toBeInTheDocument()
  })

  it('CA-9 · encerrar como procedente envia o resultado e a observação e mostra o encerramento', async () => {
    // Arrange
    const adaptador = await abrirODetalhe({
      [DETALHE]: [{ corpo: detalhe() }, { corpo: detalhe({ encerramento: ENCERRAMENTO }) }],
      [ENCERRAR]: [{ status: 200 }],
    })

    // Act
    encerrarCom('Procedente', 'Disse o nome da padaria.')

    // Assert
    expect(await screen.findByText('Denúncia encerrada.')).toBeInTheDocument()
    expect(
      await screen.findByText('Procedente · admin@exemplo.org · 09/12/2026 16:00'),
    ).toBeInTheDocument()
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({
      resultado: 'procedente',
      observacao: 'Disse o nome da padaria.',
    })
  })

  it('CA-9 · a aba "Encerradas" mostra o resultado, a observação, o e-mail e a data', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      [ENCERRADAS]: [{ corpo: [denuncia({ encerramento: ENCERRAMENTO })] }],
    })

    // Act
    renderizarRotas(rotas, '/admin/denuncias?aba=encerradas')

    // Assert
    expect(
      await screen.findByText('Procedente · admin@exemplo.org · 09/12/2026 16:00'),
    ).toBeInTheDocument()
    expect(screen.getByText('Disse o nome da padaria.')).toBeInTheDocument()
  })

  it('CA-10 · no detalhe, a mensagem removida continua com o texto e a marca "Removida"', async () => {
    // Act
    await abrirODetalhe({
      [DETALHE]: [
        {
          corpo: detalhe({
            encerramento: ENCERRAMENTO,
            conversa: [{ ...detalhe().conversa[0], removida: true }],
          }),
        },
      ],
    })

    // Assert
    const item = screen.getByText('Sou da Padaria Exemplo').closest('li')
    expect(within(item as HTMLElement).getByText('Removida')).toBeInTheDocument()
  })

  it('CA-12 · sem resultado, mostra "Escolha o resultado." e não envia', async () => {
    // Arrange
    const adaptador = await abrirODetalhe()

    // Act
    encerrarCom('', 'Conferido.')

    // Assert
    expect(await screen.findByText('Escolha o resultado.')).toBeInTheDocument()
    expect(chamadasA(adaptador, ENCERRAR)).toBe(0)
  })

  it('CA-12 · sem observação, mostra a regra e não envia', async () => {
    // Arrange
    const adaptador = await abrirODetalhe()

    // Act
    encerrarCom('Improcedente', '')

    // Assert
    expect(
      await screen.findByText('Escreva a observação, com até 500 caracteres.'),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, ENCERRAR)).toBe(0)
  })

  it('CA-13 · se outro admin encerrou antes, mostra o aviso e o encerramento dele', async () => {
    // Arrange
    await abrirODetalhe({
      [DETALHE]: [{ corpo: detalhe() }, { corpo: detalhe({ encerramento: ENCERRAMENTO }) }],
      [ENCERRAR]: [erro(409, 'Esta denúncia já foi encerrada.')],
    })

    // Act
    encerrarCom('Improcedente', 'Nada demais.')

    // Assert
    expect(await screen.findByText('Esta denúncia já foi encerrada.')).toBeInTheDocument()
    expect(
      await screen.findByText('Procedente · admin@exemplo.org · 09/12/2026 16:00'),
    ).toBeInTheDocument()
  })
})
