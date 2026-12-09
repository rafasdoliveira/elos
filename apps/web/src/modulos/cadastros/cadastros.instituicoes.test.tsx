import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

// Fila e conferência com cadastros de instituição (SPEC-005); os de doador estão em cadastros.test.tsx
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OUTRO_ID = '0f1e2d3c-4b5a-4968-8776-655443322110'
const ADMIN = { corpo: { perfil: 'admin' } }
const AVISO_DA_SAUDE =
  'Confira o registro no conselho antes de aprovar: a instituição só recebe medicamentos com o responsável técnico conferido.'

const INSTITUICAO = {
  id: ID,
  razaoSocial: 'ASSOCIACAO EXEMPLO',
  cnpj: '11222333000181',
  enviadoEm: '2026-12-08T12:00:00.000Z',
  consulta: 'feita',
  tipo: 'instituicao',
  frente: 'saude',
}

const DOADOR = {
  id: OUTRO_ID,
  razaoSocial: 'PADARIA EXEMPLO LTDA',
  cnpj: '12ABC34501DE35',
  enviadoEm: '2026-12-08T13:30:00.000Z',
  consulta: 'feita',
  tipo: 'doador',
  frente: null,
}

function detalhe(dados: Record<string, unknown> = {}) {
  const frente = (dados.frente as string | undefined) ?? 'saude'
  return {
    ...INSTITUICAO,
    endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
    cep: '60000000',
    responsavel: 'Maria Exemplo',
    email: 'contato@ong-exemplo.org.br',
    situacaoCadastral: 'ATIVA',
    codigoNaturezaJuridica: '3999',
    consultadoEm: '2026-12-08T12:00:01.000Z',
    proximaTentativa: null,
    responsavelTecnico: frente === 'saude' ? 'Joana Exemplo' : null,
    registroNoConselho: frente === 'saude' ? 'CRF-CE 12345' : null,
    ...dados,
  }
}

async function abrirODetalhe(dados: Record<string, unknown> = {}) {
  rotear({
    'GET /auth/sessao': [ADMIN],
    [`GET /cadastros/${ID}`]: [{ corpo: detalhe(dados) }],
  })
  renderizarRotas(rotas, `/admin/cadastros/${ID}`)
  await screen.findByText('Maria Exemplo')
}

function valorDe(rotulo: string): string | null | undefined {
  return screen.getByText(rotulo, { selector: 'dt' }).nextElementSibling?.textContent
}

describe('fila com instituições', () => {
  it('CA-1 · cada linha mostra o tipo, "Instituição" ou "Doador"', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [INSTITUICAO, DOADOR] }],
    })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    const [primeira, segunda] = await within(screen.getByRole('main')).findAllByRole('listitem')
    expect(within(primeira as HTMLElement).getByText('Instituição')).toBeInTheDocument()
    expect(within(segunda as HTMLElement).getByText('Doador')).toBeInTheDocument()
  })

  it('CA-2 · a linha da instituição mostra a frente', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [{ ...INSTITUICAO, frente: 'assistencia-social' }] }],
    })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    const [linha] = await within(screen.getByRole('main')).findAllByRole('listitem')
    expect(within(linha as HTMLElement).getByText('Assistência social')).toBeInTheDocument()
  })
})

describe('conferência da instituição', () => {
  it('CA-4 · fora da saúde, mostra o tipo, a frente e a natureza com o nome', async () => {
    // Act
    await abrirODetalhe({ frente: 'alimentacao' })

    // Assert
    expect(valorDe('Tipo')).toBe('Instituição')
    expect(valorDe('Frente')).toBe('Alimentação')
    expect(valorDe('Natureza jurídica')).toBe('3999 · Associação Privada')
  })

  it('CA-4 · fora da saúde, não mostra o responsável técnico', async () => {
    // Act
    await abrirODetalhe({ frente: 'assistencia-social' })

    // Assert
    expect(screen.queryByText('Responsável técnico')).not.toBeInTheDocument()
    expect(screen.queryByText('Registro no conselho')).not.toBeInTheDocument()
    expect(screen.queryByText(AVISO_DA_SAUDE)).not.toBeInTheDocument()
  })

  it('CA-5 · na saúde, mostra o responsável técnico, o registro e o aviso da conferência', async () => {
    // Act
    await abrirODetalhe()

    // Assert
    expect(valorDe('Responsável técnico')).toBe('Joana Exemplo')
    expect(valorDe('Registro no conselho')).toBe('CRF-CE 12345')
    expect(screen.getByText(AVISO_DA_SAUDE)).toBeInTheDocument()
  })

  it('CA-8 · com a consulta pendente, "Aprovar" fica desabilitado com a hora da nova tentativa', async () => {
    // Act
    await abrirODetalhe({
      consulta: 'pendente',
      situacaoCadastral: null,
      codigoNaturezaJuridica: null,
      consultadoEm: null,
      proximaTentativa: '2026-12-08T12:30:00.000Z',
    })

    // Assert
    expect(screen.getByRole('button', { name: 'Aprovar' })).toBeDisabled()
    expect(
      screen.getByText('Consulta do CNPJ pendente. Nova tentativa às 09:30.'),
    ).toBeInTheDocument()
  })

  it('CA-9 · recusar a instituição volta para a fila com "Cadastro recusado."', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      [`GET /cadastros/${ID}`]: [{ corpo: detalhe() }],
      'GET /cadastros/pendentes': [{ corpo: [] }],
      [`POST /cadastros/${ID}/recusa`]: [{ status: 204 }],
    })
    renderizarRotas(rotas, `/admin/cadastros/${ID}`)
    await screen.findByText('Maria Exemplo')
    fireEvent.click(screen.getByRole('button', { name: 'Recusar' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Recusar cadastro' })
    fireEvent.change(within(dialogo).getByLabelText('Motivo da recusa'), {
      target: { value: 'Registro no conselho não confere' },
    })

    // Act
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar recusa' }))

    // Assert
    expect(await screen.findByText('Cadastro recusado.')).toBeInTheDocument()
  })
})
