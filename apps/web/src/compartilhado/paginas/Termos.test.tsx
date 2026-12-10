import { screen } from '@testing-library/react'

import { renderizar } from '@/testes/renderizar'

import { Termos } from './Termos'

describe('Termos de uso e política de privacidade', () => {
  it('mostra o texto com o anonimato e os direitos do titular, sem o aviso de provisório', () => {
    // Act
    renderizar(<Termos />)

    // Assert
    expect(
      screen.getByRole('heading', { name: 'Termos de uso e política de privacidade' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '3. Anonimato entre as partes' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '9. Seus direitos' })).toBeInTheDocument()
    expect(screen.queryByText('Texto provisório')).not.toBeInTheDocument()
  })
})
