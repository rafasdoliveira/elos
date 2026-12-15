import { fireEvent, screen } from '@testing-library/react'

import { rotas } from '@/rotas'
import { rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const ADMIN = { corpo: { perfil: 'admin' } }
const ID = '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f'
const OFERTA = {
  id: '0f1e2d3c-4b5a-4968-8776-655443322110',
  doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
  produto: 'Pão francês',
  categoria: 'alimentos',
  situacao: 'disponivel',
  validade: '2026-12-20',
  criadaEm: '2026-12-11T12:00:00.000Z',
}
const NECESSIDADE = {
  id: 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192',
  instituicao: { razaoSocial: 'Projeto Semear', cnpj: '22333444000182' },
  descricao: 'Arroz e feijão',
  categoria: 'alimentos',
  prioridade: 'alta',
  quantidade: 10,
  atendido: 2,
  unidade: 'kg',
  situacao: 'aberta',
  criadaEm: '2026-12-11T12:00:00.000Z',
}
const CONEXAO = {
  id: ID,
  doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
  produto: 'Pão francês',
  instituicao: { razaoSocial: 'Projeto Semear', cnpj: '22333444000182' },
  necessidade: { descricao: 'Arroz e feijão' },
  situacao: 'aceita',
  prazo: '2026-12-12T12:00:00.000Z',
  criadaEm: '2026-12-11T12:00:00.000Z',
  chegada: 'retirada',
  retiradaEm: '2026-12-11T18:00:00.000Z',
}
const DETALHE = {
  conexao: {
    ...CONEXAO,
    oferta: {
      id: OFERTA.id,
      produto: 'Pão francês',
      categoria: 'alimentos',
      validade: '2026-12-20',
    },
    necessidade: {
      id: NECESSIDADE.id,
      descricao: 'Arroz e feijão',
      categoria: 'alimentos',
      prioridade: 'alta',
      quantidade: 10,
      atendido: 2,
      unidade: 'kg',
    },
    doador: OFERTA.doador,
    instituicao: NECESSIDADE.instituicao,
    respondidaEm: '2026-12-11T13:00:00.000Z',
    devolvidaEm: null,
  },
  pontuacao: {
    total: 90,
    componentes: [
      { nome: 'Prioridade', nota: 100, frase: 'Prioridade alta da necessidade' },
      { nome: 'Urgência', nota: 86, frase: 'A validade vence em 3 dias' },
      { nome: 'Proximidade', nota: 100, frase: 'Muito perto' },
      { nome: 'Equidade', nota: 75, frase: 'Sem doações há 10 dias' },
    ],
    pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
  },
  anteriores: [],
  linhaDoTempo: [
    { em: '2026-12-11T12:00:00.000Z', texto: 'Proposta criada' },
    { em: '2026-12-11T13:00:00.000Z', texto: 'Proposta aceita' },
    { em: '2026-12-11T13:00:00.000Z', texto: 'Retirada escolhida' },
  ],
  conversa: [
    {
      id: '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081',
      autor: 'instituicao',
      texto: 'Pode ser às 15h?',
      enviadaEm: '2026-12-11T14:00:00.000Z',
      removida: true,
    },
  ],
}

describe('Auditoria do admin (SPEC-032)', () => {
  it('CA-1 · mostra as ofertas da plataforma', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /admin/ofertas': [{ corpo: [OFERTA] }],
    })

    // Act
    renderizarRotas(rotas, '/admin/auditoria')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Auditoria' })).toBeInTheDocument()
    expect(await screen.findByText('PADARIA EXEMPLO LTDA')).toBeInTheDocument()
  })

  it('CA-2 · troca para as necessidades', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /admin/ofertas': [{ corpo: [OFERTA] }],
      'GET /admin/necessidades': [{ corpo: [NECESSIDADE] }],
    })
    renderizarRotas(rotas, '/admin/auditoria')

    // Act
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Necessidades' }), { button: 0 })

    // Assert
    expect(await screen.findByText('Projeto Semear')).toBeInTheDocument()
    expect(screen.getByText('Prioridade Alta')).toBeInTheDocument()
  })

  it('CA-2 · troca para as conexões', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /admin/ofertas': [{ corpo: [OFERTA] }],
      'GET /admin/conexoes': [{ corpo: [CONEXAO] }],
    })
    renderizarRotas(rotas, '/admin/auditoria')

    // Act
    fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Conexões' }), { button: 0 })

    // Assert
    expect(await screen.findByRole('link', { name: /PADARIA EXEMPLO LTDA/ })).toBeInTheDocument()
    expect(screen.getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(screen.getByText('22.333.444/0001-82')).toBeInTheDocument()
  })
})

describe('Auditoria de uma conexão (SPEC-033)', () => {
  it('CA-3 · mostra a pontuação, a linha do tempo e a conversa', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /admin/conexoes': [{ corpo: [CONEXAO] }],
      [`GET /admin/conexoes/${ID}`]: [{ corpo: DETALHE }],
    })
    renderizarRotas(rotas, '/admin/auditoria?aba=conexoes')
    // Act
    fireEvent.click(await screen.findByRole('link', { name: /PADARIA EXEMPLO LTDA/ }))

    // Assert
    expect(await screen.findByText('90')).toBeInTheDocument()
    expect(await screen.findByText('Proposta aceita')).toBeInTheDocument()
    expect(screen.getByText('Pode ser às 15h?')).toBeInTheDocument()
    expect(screen.getByText('Removida pela moderação')).toBeInTheDocument()
  })
})
