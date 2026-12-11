import { fireEvent, screen, within } from '@testing-library/react'
import { z } from 'zod'

import { buscar, definirAoTerminarSessao } from '@/compartilhado/api'
import { guardar } from '@/compartilhado/guardados'
import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

import { quandoASessaoTerminar } from './sessao'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const SEM_SESSAO = { status: 401, corpo: { status: 401, mensagem: 'Entre.', traceId: TRACE_ID } }

describe('sessão nos painéis', () => {
  afterEach(() => {
    definirAoTerminarSessao(undefined)
  })

  it('CA-10 · ao voltar com o acesso vencido, renova e chega ao painel sem a senha', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [SEM_SESSAO, { corpo: { perfil: 'empresa' } }],
      'POST /auth/renovar': [{ corpo: { perfil: 'empresa' } }],
    })

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Painel do doador' })).toBeInTheDocument()
  })

  it('sem sessão, o início mostra a apresentação sem aviso (SPEC-029)', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [SEM_SESSAO], 'POST /auth/renovar': [SEM_SESSAO] })

    // Act
    renderizarRotas(rotas, '/')

    // Assert
    // A página chega por import dinâmico, que o primeiro carregamento pode demorar mais de 1 s
    const topo = await screen.findByRole('banner', {}, { timeout: 5000 })
    expect(within(topo).getByRole('link', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByText('Sua sessão terminou. Entre de novo.')).not.toBeInTheDocument()
  })

  it('sem sessão, o painel leva a /entrar', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [SEM_SESSAO], 'POST /auth/renovar': [SEM_SESSAO] })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('o painel de outro perfil leva ao painel da própria conta', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [{ corpo: { perfil: 'empresa' } }] })

    // Act
    renderizarRotas(rotas, '/admin')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Painel do doador' })).toBeInTheDocument()
  })

  it('CA-13 · quando a sessão termina, leva a /entrar com "Sua sessão terminou. Entre de novo."', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [SEM_SESSAO], 'POST /auth/renovar': [SEM_SESSAO] })
    const { roteador, clienteDeConsultas } = renderizarRotas(rotas, '/entrar')
    await screen.findByRole('button', { name: 'Entrar' })
    const aoTerminar = quandoASessaoTerminar(roteador, clienteDeConsultas)

    // Act
    aoTerminar()

    // Assert
    expect(await screen.findByText('Sua sessão terminou. Entre de novo.')).toBeInTheDocument()
  })

  it('SPEC-018 CA-9 · quando a sessão termina, o que ficou guardado no aparelho sai', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [SEM_SESSAO] })
    const { roteador, clienteDeConsultas } = renderizarRotas(rotas, '/entrar')
    await screen.findByRole('button', { name: 'Entrar' })
    guardar('propostas', [])
    const aoTerminar = quandoASessaoTerminar(roteador, clienteDeConsultas)

    // Act
    aoTerminar()

    // Assert
    expect(localStorage.length).toBe(0)
  })

  it('CA-13 · uma chamada com 401 e a renovação recusada levam a /entrar com o aviso', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [{ corpo: { perfil: 'empresa' } }, SEM_SESSAO],
      'GET /ofertas': [SEM_SESSAO],
      'POST /auth/renovar': [SEM_SESSAO],
    })
    const { roteador, clienteDeConsultas } = renderizarRotas(rotas, '/doador')
    await screen.findByRole('heading', { name: 'Painel do doador' })
    definirAoTerminarSessao(quandoASessaoTerminar(roteador, clienteDeConsultas))

    // Act
    await buscar('/ofertas', z.unknown()).catch(() => undefined)

    // Assert
    expect(await screen.findByText('Sua sessão terminou. Entre de novo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('CA-15 · "Sair" chama a api e leva a /entrar', async () => {
    // Arrange
    const adaptador = rotear({
      'GET /auth/sessao': [{ corpo: { perfil: 'empresa' } }, SEM_SESSAO],
      'POST /auth/renovar': [SEM_SESSAO],
      'POST /auth/sair': [{ status: 204 }],
    })
    renderizarRotas(rotas, '/doador')
    await screen.findByRole('heading', { name: 'Painel do doador' })

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }))

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/sair')).toBe(1)
  })
})
