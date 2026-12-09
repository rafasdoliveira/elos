import { act, fireEvent, screen } from '@testing-library/react'

import { dispensarConvite } from '@/compartilhado/instalacao'
import { rotas } from '@/rotas'
import { rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

// O navegador oferece a instalação com o evento beforeinstallprompt, que traz o prompt()
function oferecerInstalacao() {
  const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(() => Promise.resolve()),
  })
  act(() => {
    window.dispatchEvent(evento)
  })
  return evento
}

async function abrirOEntrar() {
  rotear({ 'GET /auth/sessao': [{ status: 401 }] })
  renderizarRotas(rotas, '/entrar')
  await screen.findByLabelText('E-mail')
}

afterEach(() => {
  act(() => dispensarConvite())
})

describe('Convite de instalação (SPEC-018)', () => {
  it('CA-2 · sem a oferta do navegador, o aviso não aparece', async () => {
    // Act
    await abrirOEntrar()

    // Assert
    expect(screen.queryByText('Instalar o Elos')).not.toBeInTheDocument()
  })

  it('CA-2 · com a oferta do navegador, o /entrar convida a instalar', async () => {
    // Arrange
    await abrirOEntrar()

    // Act
    oferecerInstalacao()

    // Assert
    expect(screen.getByText('Instalar o Elos')).toBeInTheDocument()
    expect(screen.getByText('Abra pela tela inicial do celular.')).toBeInTheDocument()
  })

  it('CA-2 · "Instalar" abre a instalação do navegador', async () => {
    // Arrange
    await abrirOEntrar()
    const evento = oferecerInstalacao()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Instalar' }))

    // Assert
    expect(evento.prompt).toHaveBeenCalledOnce()
    expect(evento.defaultPrevented).toBe(true)
    expect(screen.queryByText('Instalar o Elos')).not.toBeInTheDocument()
  })

  it('CA-2 · "Agora não" esconde o aviso', async () => {
    // Arrange
    await abrirOEntrar()
    const evento = oferecerInstalacao()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }))

    // Assert
    expect(screen.queryByText('Instalar o Elos')).not.toBeInTheDocument()
    expect(evento.prompt).not.toHaveBeenCalled()
  })
})
