import { screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const SEM_SESSAO = {
  status: 401,
  corpo: {
    status: 401,
    mensagem: 'Entre para continuar.',
    traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
  },
}

const LIBERADO = {
  emFormacao: false,
  doacoes: 12,
  instituicoes: 6,
  doadores: 6,
  categorias: [{ categoria: 'alimentos', kg: 120.5 }, { categoria: 'higiene' }],
}

// 18:05 UTC são 15:05 em Fortaleza
function impacto(dados: Record<string, unknown> = {}) {
  return { mes: LIBERADO, total: LIBERADO, atualizadoEm: '2026-12-09T18:05:00.000Z', ...dados }
}

async function cartaoNaEntrada(resposta: { status?: number; corpo?: unknown }) {
  rotear({ 'GET /auth/sessao': [SEM_SESSAO], 'GET /impacto': [resposta] })
  renderizarRotas(rotas, '/entrar')
  await screen.findByRole('button', { name: 'Entrar' })
}

describe('Impacto do Elos (SPEC-014)', () => {
  it('CA-1 · na entrada, mostra os dois períodos, os kg e a hora do cálculo', async () => {
    // Act
    await cartaoNaEntrada({ corpo: impacto() })

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Impacto do Elos' })
    for (const texto of ['Este mês', 'Desde o início', 'Atualizado às 15:05']) {
      expect(within(cartao).getByText(texto)).toBeInTheDocument()
    }
    expect(within(cartao).getAllByText('12 doações concluídas')).toHaveLength(2)
    expect(within(cartao).getAllByText('6 instituições atendidas')).toHaveLength(2)
    expect(within(cartao).getAllByText('6 doadores ativos')).toHaveLength(2)
    expect(within(cartao).getAllByText('Alimentos · 120,5 kg')).toHaveLength(2)
  })

  it('CA-2 · o período sem o mínimo mostra "Dados em formação", e o outro os números', async () => {
    // Act
    await cartaoNaEntrada({ corpo: impacto({ mes: { emFormacao: true } }) })

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Impacto do Elos' })
    expect(within(cartao).getByText('Dados em formação')).toBeInTheDocument()
    expect(within(cartao).getByText('12 doações concluídas')).toBeInTheDocument()
  })

  it('CA-3 · a categoria sem o mínimo aparece como "dados em formação"', async () => {
    // Act
    await cartaoNaEntrada({ corpo: impacto() })

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Impacto do Elos' })
    expect(within(cartao).getAllByText('Produtos de higiene · dados em formação')).toHaveLength(2)
  })

  it('CA-4 · sem doação nenhuma, os dois períodos ficam em formação', async () => {
    // Act
    await cartaoNaEntrada({
      corpo: impacto({ mes: { emFormacao: true }, total: { emFormacao: true } }),
    })

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Impacto do Elos' })
    expect(within(cartao).getAllByText('Dados em formação')).toHaveLength(2)
  })

  it('CA-5 · na falha da api, o cartão não aparece e a tela de entrar continua', async () => {
    // Act
    await cartaoNaEntrada({ status: 500, corpo: {} })

    // Assert
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Impacto do Elos' })).not.toBeInTheDocument()
  })

  it.each([
    ['instituição', 'instituicao', '/instituicao', { 'GET /propostas': [{ corpo: [] }] }],
    ['admin', 'admin', '/admin', { 'GET /cadastros/pendentes': [{ corpo: [] }] }],
    ['doador', 'empresa', '/doador', { 'GET /ofertas': [{ corpo: [] }] }],
  ])('CA-6 · o painel de %s mostra o mesmo cartão', async (_quem, perfil, caminho, extras) => {
    // Arrange
    rotear({
      'GET /auth/sessao': [{ corpo: { perfil } }],
      'GET /impacto': [{ corpo: impacto() }],
      'GET /impacto/doador': [
        { corpo: { mes: { doacoes: 0, categorias: [] }, total: { doacoes: 0, categorias: [] } } },
      ],
      ...extras,
    })

    // Act
    renderizarRotas(rotas, caminho)

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Impacto do Elos' })
    expect(within(cartao).getAllByText('Alimentos · 120,5 kg')).toHaveLength(2)
  })
})

function doDoador(mes: unknown, total: unknown) {
  rotear({
    'GET /auth/sessao': [{ corpo: { perfil: 'empresa' } }],
    'GET /ofertas': [{ corpo: [] }],
    'GET /impacto': [{ status: 500, corpo: {} }],
    'GET /impacto/doador': [{ corpo: { mes, total } }],
  })
  renderizarRotas(rotas, '/doador')
}

describe('Nosso impacto (SPEC-015)', () => {
  it('CA-1 · mostra as doações e os kg de cada categoria no mês e no total', async () => {
    // Act
    doDoador(
      {
        doacoes: 3,
        categorias: [
          { categoria: 'alimentos', kg: 25 },
          { categoria: 'higiene', kg: 2.5 },
        ],
      },
      {
        doacoes: 4,
        categorias: [
          { categoria: 'alimentos', kg: 30 },
          { categoria: 'higiene', kg: 2.5 },
        ],
      },
    )

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Nosso impacto' })
    for (const texto of [
      '3 doações concluídas',
      '4 doações concluídas',
      'Alimentos · 25,0 kg',
      'Alimentos · 30,0 kg',
    ]) {
      expect(within(cartao).getByText(texto)).toBeInTheDocument()
    }
    expect(within(cartao).getAllByText('Produtos de higiene · 2,5 kg')).toHaveLength(2)
  })

  it('CA-2 · uma doação fica no singular', async () => {
    // Act
    const um = { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 10 }] }
    doDoador(um, um)

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Nosso impacto' })
    expect(within(cartao).getAllByText('1 doação concluída')).toHaveLength(2)
  })

  it('CA-3 · sem doação concluída, explica quando os números aparecem', async () => {
    // Act
    const zero = { doacoes: 0, categorias: [] }
    doDoador(zero, zero)

    // Assert
    expect(
      await screen.findByText('Seus números aparecem depois da primeira doação concluída.'),
    ).toBeInTheDocument()
  })

  it('CA-4 · só com doações de meses anteriores, o mês avisa e o total mostra', async () => {
    // Act
    doDoador(
      { doacoes: 0, categorias: [] },
      { doacoes: 2, categorias: [{ categoria: 'alimentos', kg: 8 }] },
    )

    // Assert
    const cartao = await screen.findByRole('region', { name: 'Nosso impacto' })
    expect(within(cartao).getByText('Nenhuma doação concluída este mês.')).toBeInTheDocument()
    expect(within(cartao).getByText('2 doações concluídas')).toBeInTheDocument()
  })
})

function daInstituicao(mes: unknown, total: unknown) {
  rotear({
    'GET /auth/sessao': [{ corpo: { perfil: 'instituicao' } }],
    'GET /propostas': [{ corpo: [] }],
    'GET /impacto': [{ status: 500, corpo: {} }],
    'GET /impacto/instituicao': [{ corpo: { mes, total } }],
  })
  renderizarRotas(rotas, '/instituicao')
}

describe('O que recebemos (SPEC-016)', () => {
  it('CA-1 · mostra as doações recebidas e os kg de cada categoria no mês e no total', async () => {
    // Act
    daInstituicao(
      {
        doacoes: 3,
        categorias: [
          { categoria: 'alimentos', kg: 25 },
          { categoria: 'higiene', kg: 2.5 },
        ],
      },
      {
        doacoes: 4,
        categorias: [
          { categoria: 'alimentos', kg: 30 },
          { categoria: 'higiene', kg: 2.5 },
        ],
      },
    )

    // Assert
    const cartao = await screen.findByRole('region', { name: 'O que recebemos' })
    for (const texto of [
      'Este mês',
      'Desde o início',
      '3 doações recebidas',
      '4 doações recebidas',
      'Alimentos · 25,0 kg',
      'Alimentos · 30,0 kg',
    ]) {
      expect(within(cartao).getByText(texto)).toBeInTheDocument()
    }
    expect(within(cartao).getAllByText('Produtos de higiene · 2,5 kg')).toHaveLength(2)
  })

  it('CA-2 · uma doação fica no singular', async () => {
    // Act
    const um = { doacoes: 1, categorias: [{ categoria: 'alimentos', kg: 10 }] }
    daInstituicao(um, um)

    // Assert
    const cartao = await screen.findByRole('region', { name: 'O que recebemos' })
    expect(within(cartao).getAllByText('1 doação recebida')).toHaveLength(2)
  })

  it('CA-3 · sem doação recebida, explica quando os números aparecem', async () => {
    // Act
    const zero = { doacoes: 0, categorias: [] }
    daInstituicao(zero, zero)

    // Assert
    expect(
      await screen.findByText('Seus números aparecem depois da primeira doação recebida.'),
    ).toBeInTheDocument()
  })

  it('CA-4 · só com doações de meses anteriores, o mês avisa e o total mostra', async () => {
    // Act
    daInstituicao(
      { doacoes: 0, categorias: [] },
      { doacoes: 2, categorias: [{ categoria: 'alimentos', kg: 8 }] },
    )

    // Assert
    const cartao = await screen.findByRole('region', { name: 'O que recebemos' })
    expect(within(cartao).getByText('Nenhuma doação recebida este mês.')).toBeInTheDocument()
    expect(within(cartao).getByText('2 doações recebidas')).toBeInTheDocument()
  })
})
