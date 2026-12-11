import { act, fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OUTRO_ID = '0f1e2d3c-4b5a-4968-8776-655443322110'
const MOTIVO = 'CNPJ não pertence a um estabelecimento comercial'
const ADMIN = { corpo: { perfil: 'admin' } }

async function aprovarComConfirmacao() {
  fireEvent.click(screen.getByRole('button', { name: 'Aprovar' }))
  const dialogo = await screen.findByRole('dialog')
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Aprovar' }))
}

const ANTIGO = {
  id: ID,
  razaoSocial: 'PADARIA EXEMPLO LTDA',
  cnpj: '11222333000181',
  enviadoEm: '2026-12-08T12:00:00.000Z',
  consulta: 'feita',
  tipo: 'doador',
  frente: null,
}

const NOVO = {
  id: OUTRO_ID,
  razaoSocial: 'MERCADO EXEMPLO LTDA',
  cnpj: '12ABC34501DE35',
  enviadoEm: '2026-12-08T13:30:00.000Z',
  consulta: 'pendente',
  tipo: 'doador',
  frente: null,
}

function detalhe(consulta: 'feita' | 'pendente' = 'feita') {
  return {
    ...ANTIGO,
    consulta,
    endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
    cep: '60000000',
    responsavel: 'Maria Exemplo',
    email: 'contato@padaria-exemplo.com.br',
    situacaoCadastral: consulta === 'feita' ? 'ATIVA' : null,
    codigoNaturezaJuridica: consulta === 'feita' ? '2062' : null,
    consultadoEm: consulta === 'feita' ? '2026-12-08T12:00:01.000Z' : null,
    proximaTentativa: consulta === 'pendente' ? '2026-12-08T12:30:00.000Z' : null,
    responsavelTecnico: null,
    registroNoConselho: null,
  }
}

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

async function abrirODetalhe(consulta: 'feita' | 'pendente', extras = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [ADMIN],
    // A fila só é buscada depois da decisão, já sem o cadastro decidido
    'GET /cadastros/pendentes': [{ corpo: [] }],
    [`GET /cadastros/${ID}`]: [{ corpo: detalhe(consulta) }],
    ...extras,
  })
  renderizarRotas(rotas, `/admin/cadastros/${ID}`)
  await screen.findByText('Maria Exemplo')
  return adaptador
}

async function recusarCom(motivo: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Recusar' }))
  const dialogo = await screen.findByRole('dialog', { name: 'Recusar cadastro' })
  fireEvent.change(within(dialogo).getByLabelText('Motivo da recusa'), {
    target: { value: motivo },
  })
  return dialogo
}

describe('fila de cadastros', () => {
  it('CA-1 · lista os cadastros na ordem da api, com CNPJ, data do envio e consulta', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [ADMIN], 'GET /cadastros/pendentes': [{ corpo: [ANTIGO, NOVO] }] })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    const linhas = await within(screen.getByRole('main')).findAllByRole('listitem')
    expect(within(linhas[0] as HTMLElement).getByText('PADARIA EXEMPLO LTDA')).toBeInTheDocument()
    expect(within(linhas[0] as HTMLElement).getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(within(linhas[0] as HTMLElement).getByText('08/12/2026 09:00')).toBeInTheDocument()
    expect(within(linhas[0] as HTMLElement).getByText('CNPJ ativo')).toBeInTheDocument()
    expect(within(linhas[1] as HTMLElement).getByText('12.ABC.345/01DE-35')).toBeInTheDocument()
    expect(
      within(linhas[1] as HTMLElement).getByText('Consulta do CNPJ pendente'),
    ).toBeInTheDocument()
  })

  it('CA-1 · a fila fica no /admin, com o título e o botão "Sair"', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [ADMIN], 'GET /cadastros/pendentes': [{ corpo: [] }] })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Aprovações de cadastro' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument()
  })

  it('CA-4 · sem cadastros, mostra "Nenhum cadastro aguardando análise."', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [ADMIN], 'GET /cadastros/pendentes': [{ corpo: [] }] })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    expect(await screen.findByText('Nenhum cadastro aguardando análise.')).toBeInTheDocument()
  })

  it('CA-5 · clicar no cadastro abre a conferência dele', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [ANTIGO] }],
      [`GET /cadastros/${ID}`]: [{ corpo: detalhe() }],
    })
    renderizarRotas(rotas, '/admin')

    // Act
    fireEvent.click(await screen.findByRole('link', { name: /PADARIA EXEMPLO LTDA/ }))

    // Assert
    expect(await screen.findByText('Maria Exemplo')).toBeInTheDocument()
  })

  it('uma conta de doador que abre /admin vai ao próprio painel', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [{ corpo: { perfil: 'empresa' } }] })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Painel do doador' })).toBeInTheDocument()
  })
})

describe('conferência do cadastro', () => {
  it('CA-5 · mostra os dados do cadastro e os botões "Aprovar" e "Recusar"', async () => {
    // Act
    await abrirODetalhe('feita')

    // Assert
    for (const texto of [
      'PADARIA EXEMPLO LTDA',
      '11.222.333/0001-81',
      'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
      '60000000',
      'contato@padaria-exemplo.com.br',
      'ATIVA',
      '2062',
      '08/12/2026 09:00',
    ]) {
      expect(screen.getByText(texto)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Aprovar' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Recusar' })).toBeEnabled()
  })

  it('CA-6 · aprovar volta à fila com "Cadastro aprovado."', async () => {
    // Arrange
    await abrirODetalhe('feita', { [`POST /cadastros/${ID}/aprovacao`]: [{ status: 204 }] })

    // Act
    await aprovarComConfirmacao()

    // Assert
    expect(await screen.findByText('Nenhum cadastro aguardando análise.')).toBeInTheDocument()
    expect(screen.getByText('Cadastro aprovado.')).toBeInTheDocument()
  })

  it('CA-6 · partindo da fila, o cadastro aprovado some dela na volta, sem esperar a nova busca', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [ANTIGO] }, { corpo: [] }],
      [`GET /cadastros/${ID}`]: [{ corpo: detalhe() }],
      [`POST /cadastros/${ID}/aprovacao`]: [{ status: 204 }],
    })
    renderizarRotas(rotas, '/admin')
    fireEvent.click(await screen.findByRole('link', { name: /PADARIA EXEMPLO LTDA/ }))
    await screen.findByText('Maria Exemplo')

    // Act
    await aprovarComConfirmacao()

    // Assert
    expect(await screen.findByText('Cadastro aprovado.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /PADARIA EXEMPLO LTDA/ })).not.toBeInTheDocument()
  })

  it('o aviso da decisão sai do histórico, para não voltar ao recarregar a página', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [ADMIN], 'GET /cadastros/pendentes': [{ corpo: [] }] })
    const { roteador } = renderizarRotas(rotas, '/entrar')

    // Act
    await act(() => roteador.navigate('/admin', { state: { aviso: 'Cadastro aprovado.' } }))

    // Assert
    expect(await screen.findByText('Cadastro aprovado.')).toBeInTheDocument()
    await vi.waitFor(() => expect(roteador.state.location.state).toBeNull())
  })

  it('CA-9 · com a consulta pendente, "Aprovar" fica desabilitado e mostra a próxima tentativa', async () => {
    // Act
    await abrirODetalhe('pendente')

    // Assert
    expect(screen.getByRole('button', { name: 'Aprovar' })).toBeDisabled()
    expect(
      screen.getByText('Consulta do CNPJ pendente. Nova tentativa às 09:30.'),
    ).toBeInTheDocument()
  })

  it('CA-10 · recusar com o motivo envia o motivo e volta à fila com "Cadastro recusado."', async () => {
    // Arrange
    const adaptador = await abrirODetalhe('pendente', {
      [`POST /cadastros/${ID}/recusa`]: [{ status: 204 }],
    })
    const dialogo = await recusarCom(MOTIVO)

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar recusa' }))

    // Assert
    expect(await screen.findByText('Cadastro recusado.')).toBeInTheDocument()
    const envio = adaptador.mock.calls.find(([config]) => config.method === 'post')
    expect(JSON.parse(String(envio?.[0].data))).toEqual({ motivo: MOTIVO })
  })

  it('CA-11 · o motivo vazio mostra "Informe o motivo da recusa." e não envia', async () => {
    // Arrange
    const adaptador = await abrirODetalhe('feita')
    const dialogo = await recusarCom('   ')

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar recusa' }))

    // Assert
    expect(await within(dialogo).findByText('Informe o motivo da recusa.')).toBeInTheDocument()
    expect(chamadasA(adaptador, `POST /cadastros/${ID}/recusa`)).toBe(0)
  })

  it('CA-11 · o motivo com mais de 500 caracteres mostra o limite e não envia', async () => {
    // Arrange
    const adaptador = await abrirODetalhe('feita')
    const dialogo = await recusarCom('a'.repeat(501))

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar recusa' }))

    // Assert
    expect(
      await within(dialogo).findByText('O motivo pode ter até 500 caracteres.'),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, `POST /cadastros/${ID}/recusa`)).toBe(0)
  })

  it('CA-16 · cadastro já analisado mostra a mensagem na fila atualizada', async () => {
    // Arrange
    await abrirODetalhe('feita', {
      [`POST /cadastros/${ID}/aprovacao`]: [erro(409, 'Este cadastro já foi analisado.')],
    })

    // Act
    await aprovarComConfirmacao()

    // Assert
    // A mensagem aparece na conferência e de novo na fila: o que vale é a fila, no fim
    expect(await screen.findByText('Nenhum cadastro aguardando análise.')).toBeInTheDocument()
    expect(screen.getByText('Este cadastro já foi analisado.')).toBeInTheDocument()
  })

  it('CA-17 · cadastro inexistente mostra "Cadastro não encontrado."', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      [`GET /cadastros/${ID}`]: [erro(404, 'Cadastro não encontrado.')],
    })

    // Act
    renderizarRotas(rotas, `/admin/cadastros/${ID}`)

    // Assert
    expect(await screen.findByText('Cadastro não encontrado.')).toBeInTheDocument()
  })
})
