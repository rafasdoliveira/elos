import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { falharSemResposta, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

import { guardar } from './guardados'

// SPEC-018: o app no celular sem conexão. As telas são abertas com conexão (o app guarda a
// resposta) e depois sem ela, num QueryClient novo, como quem reabre o app na rua
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const INSTITUICAO = { corpo: { perfil: 'instituicao' } }
const DOADOR = { corpo: { perfil: 'empresa' } }
// 12:41 UTC são 09:41 em Fortaleza
const AGORA = new Date('2026-12-09T12:41:00.000Z')
const PRAZO = '2026-12-09T20:00:00.000Z'
const ENDERECO = 'Rua Exemplo, 100 · Centro · Fortaleza/CE'
const SEM_CONEXAO = 'Sem conexão. Mostrando dados de 09:41.'
const SEM_DADOS = 'Sem conexão e sem dados guardados nas últimas 24 horas.'
const PRECISA_DE_CONEXAO =
  'Aceitar, recusar e enviar mensagens precisam de conexão. A resposta a uma proposta só vale quando chega ao servidor, dentro do prazo.'

function propostaNaLista(dados: Record<string, unknown> = {}) {
  return {
    id: ID,
    produto: 'Leite UHT integral',
    categoria: 'alimentos',
    situacao: 'pendente',
    prazo: PRAZO,
    ...dados,
  }
}

function proposta(dados: Record<string, unknown> = {}) {
  return {
    ...propostaNaLista(),
    itens: 3,
    validade: '2026-12-10',
    distancia: 'Muito perto',
    necessidade: { descricao: 'Leite', falta: 60, unidade: 'litros' },
    pontuacao: 97,
    componentes: [{ nome: 'Prioridade', nota: 100, frase: 'Prioridade alta da necessidade' }],
    ...dados,
  }
}

const EM_RETIRADA = { situacao: 'aceita', enderecoDeRetirada: ENDERECO, codigoDeRetirada: 'K7Q258' }

function necessidade() {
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
  }
}

function oferta() {
  return {
    id: ID,
    produto: 'Pão francês',
    categoria: 'alimentos',
    validade: '2026-12-09',
    itens: 1,
    modo: 'moto',
    situacao: 'conectada',
  }
}

// Abre a tela com conexão e espera o texto que prova que a resposta chegou (e foi guardada)
async function abrirComConexao(
  endereco: string,
  mapa: Parameters<typeof rotear>[0],
  texto: string,
) {
  rotear(mapa)
  const tela = renderizarRotas(rotas, endereco)
  await screen.findByText(texto)
  tela.unmount()
}

function abrirSemConexao(endereco: string) {
  onlineManager.setOnline(false)
  rotear({})
  renderizarRotas(rotas, endereco)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(AGORA)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Listas guardadas (SPEC-018)', () => {
  it('CA-3 · sem conexão, a lista de propostas guardada aparece com a hora', async () => {
    // Arrange
    await abrirComConexao(
      '/instituicao/propostas',
      { 'GET /auth/sessao': [INSTITUICAO], 'GET /propostas': [{ corpo: [propostaNaLista()] }] },
      'Leite UHT integral',
    )

    // Act
    abrirSemConexao('/instituicao/propostas')

    // Assert
    expect(await screen.findByText(SEM_CONEXAO)).toBeInTheDocument()
    expect(screen.getByText('Leite UHT integral')).toBeInTheDocument()
  })

  it('CA-4 · sem conexão, a lista de necessidades guardada aparece com a hora', async () => {
    // Arrange
    await abrirComConexao(
      '/instituicao/necessidades?situacao=aberta',
      {
        'GET /auth/sessao': [INSTITUICAO],
        'GET /necessidades?situacao=aberta': [{ corpo: [necessidade()] }],
      },
      'Arroz',
    )

    // Act
    abrirSemConexao('/instituicao/necessidades?situacao=aberta')

    // Assert
    expect(await screen.findByText(SEM_CONEXAO)).toBeInTheDocument()
    expect(screen.getByText('Arroz')).toBeInTheDocument()
  })

  it('CA-4 · sem conexão, a lista de ofertas guardada aparece com a hora', async () => {
    // Arrange
    await abrirComConexao(
      '/doador',
      { 'GET /auth/sessao': [DOADOR], 'GET /ofertas': [{ corpo: [oferta()] }] },
      'Pão francês',
    )

    // Act
    abrirSemConexao('/doador')

    // Assert
    expect(await screen.findByText(SEM_CONEXAO)).toBeInTheDocument()
    expect(screen.getByText('Pão francês')).toBeInTheDocument()
  })

  it('CA-3 · com sinal mas sem resposta da api, a lista guardada aparece com a hora', async () => {
    // Arrange
    await abrirComConexao(
      '/instituicao/propostas',
      { 'GET /auth/sessao': [INSTITUICAO], 'GET /propostas': [{ corpo: [propostaNaLista()] }] },
      'Leite UHT integral',
    )
    falharSemResposta()

    // Act
    renderizarRotas(rotas, '/instituicao/propostas')

    // Assert
    expect(await screen.findByText(SEM_CONEXAO)).toBeInTheDocument()
    expect(screen.getByText('Leite UHT integral')).toBeInTheDocument()
  })

  it('CA-7 · a lista guardada há mais de 24 horas não aparece', async () => {
    // Arrange
    guardar('propostas', [propostaNaLista()], new Date(AGORA.getTime() - 25 * 60 * 60 * 1000))

    // Act
    abrirSemConexao('/instituicao/propostas')

    // Assert
    expect(await screen.findByText(SEM_DADOS)).toBeInTheDocument()
    expect(screen.queryByText('Leite UHT integral')).not.toBeInTheDocument()
  })
})

describe('Retirada sem conexão (SPEC-018)', () => {
  const comRetirada = {
    'GET /auth/sessao': [INSTITUICAO],
    [`GET /propostas/${ID}`]: [{ corpo: proposta(EM_RETIRADA) }],
  }

  it('CA-5 · sem conexão, o código e o endereço da retirada em andamento aparecem', async () => {
    // Arrange
    await abrirComConexao(`/instituicao/propostas/${ID}`, comRetirada, 'K7Q258')

    // Act
    abrirSemConexao(`/instituicao/propostas/${ID}`)

    // Assert
    const retirada = await screen.findByRole('region', { name: 'Retirada' })
    expect(within(retirada).getByText('K7Q258')).toBeInTheDocument()
    expect(within(retirada).getByText(`Busque no endereço: ${ENDERECO}`)).toBeInTheDocument()
    expect(screen.getByText(SEM_CONEXAO)).toBeInTheDocument()
  })

  it('CA-8 · a retirada terminada apaga o código e o endereço do aparelho', async () => {
    // Arrange
    await abrirComConexao(`/instituicao/propostas/${ID}`, comRetirada, 'K7Q258')
    await abrirComConexao(
      `/instituicao/propostas/${ID}`,
      {
        'GET /auth/sessao': [INSTITUICAO],
        [`GET /propostas/${ID}`]: [{ corpo: proposta({ ...EM_RETIRADA, retiradaEm: PRAZO }) }],
      },
      'Pontuação 97 de 100',
    )

    // Act
    abrirSemConexao(`/instituicao/propostas/${ID}`)

    // Assert
    expect(await screen.findByText(SEM_DADOS)).toBeInTheDocument()
    expect(screen.queryByText('K7Q258')).not.toBeInTheDocument()
  })

  it('CA-8 · a proposta que não é mais da instituição apaga o código e o endereço', async () => {
    // Arrange
    await abrirComConexao(`/instituicao/propostas/${ID}`, comRetirada, 'K7Q258')
    await abrirComConexao(
      `/instituicao/propostas/${ID}`,
      {
        'GET /auth/sessao': [INSTITUICAO],
        [`GET /propostas/${ID}`]: [
          {
            status: 404,
            corpo: {
              status: 404,
              mensagem: 'Proposta não encontrada.',
              traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
            },
          },
        ],
      },
      'Proposta não encontrada.',
    )

    // Act
    abrirSemConexao(`/instituicao/propostas/${ID}`)

    // Assert
    expect(await screen.findByText(SEM_DADOS)).toBeInTheDocument()
  })
})

describe('Ações sem conexão (SPEC-018)', () => {
  async function abrirAPropostaPendente() {
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      [`GET /propostas/${ID}`]: [{ corpo: proposta() }],
    })
    renderizarRotas(rotas, `/instituicao/propostas/${ID}`)
    await screen.findByText('Pontuação 97 de 100')
  }

  it('CA-6 · sem conexão, aceitar e recusar ficam desativados, com a explicação', async () => {
    // Arrange
    await abrirAPropostaPendente()

    // Act
    act(() => onlineManager.setOnline(false))

    // Assert
    expect(screen.getByRole('button', { name: 'Aceitar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Recusar' })).toBeDisabled()
    expect(screen.getByText(PRECISA_DE_CONEXAO)).toBeInTheDocument()
  })

  it('CA-6 · com a conexão de volta, aceitar e recusar voltam a funcionar', async () => {
    // Arrange
    await abrirAPropostaPendente()
    act(() => onlineManager.setOnline(false))

    // Act
    act(() => onlineManager.setOnline(true))

    // Assert
    expect(screen.getByRole('button', { name: 'Aceitar' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Recusar' })).toBeEnabled()
    expect(screen.queryByText(PRECISA_DE_CONEXAO)).not.toBeInTheDocument()
  })

  it('CA-6 · sem conexão, enviar mensagem fica desativado', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      [`GET /propostas/${ID}`]: [{ corpo: proposta(EM_RETIRADA) }],
      [`GET /propostas/${ID}/mensagens`]: [{ corpo: [] }],
    })
    renderizarRotas(rotas, `/instituicao/propostas/${ID}`)
    await screen.findByRole('button', { name: 'Enviar' })

    // Act
    act(() => onlineManager.setOnline(false))

    // Assert
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('CA-6 · sem conexão, confirmar a retirada fica desativado', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [DOADOR], 'GET /ofertas': [{ corpo: [oferta()] }] })
    renderizarRotas(rotas, '/doador')
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar retirada' }))

    // Act
    act(() => onlineManager.setOnline(false))

    // Assert
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled()
    expect(screen.getByText(PRECISA_DE_CONEXAO)).toBeInTheDocument()
  })
})

describe('O que fica no aparelho (SPEC-018)', () => {
  it('CA-9 · ao sair da conta, nada do que foi guardado continua no navegador', async () => {
    // Arrange
    await abrirComConexao(
      '/instituicao/propostas',
      { 'GET /auth/sessao': [INSTITUICAO], 'GET /propostas': [{ corpo: [propostaNaLista()] }] },
      'Leite UHT integral',
    )
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      'GET /propostas': [{ corpo: [] }],
      'POST /auth/sair': [{ status: 204 }],
    })
    renderizarRotas(rotas, '/instituicao')
    const sair = await screen.findByRole('button', { name: 'Sair' })

    // Act
    fireEvent.click(sair)

    // Assert
    await waitFor(() => expect(localStorage.length).toBe(0))
  })

  it('CA-10 · com conexão, só as respostas permitidas ficam guardadas, sem mensagens', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [INSTITUICAO],
      [`GET /propostas/${ID}`]: [{ corpo: proposta(EM_RETIRADA) }],
      [`GET /propostas/${ID}/mensagens`]: [
        {
          corpo: [
            {
              id: ID,
              autor: 'doador',
              texto: 'Pode vir às 15h',
              enviadaEm: '2026-12-09T12:00:00.000Z',
              denunciada: false,
              removida: false,
            },
          ],
        },
      ],
    })

    // Act
    renderizarRotas(rotas, `/instituicao/propostas/${ID}`)
    await screen.findByText('Pode vir às 15h')

    // Assert
    const chaves = Object.keys(localStorage)
    expect(chaves).toEqual([`elos:retirada:${ID}`])
    const guardado = JSON.parse(localStorage.getItem(`elos:retirada:${ID}`) ?? '{}')
    expect(guardado.dados).toEqual({ codigo: 'K7Q258', endereco: ENDERECO })
    expect(JSON.stringify(localStorage)).not.toContain('Pode vir às 15h')
  })
})
