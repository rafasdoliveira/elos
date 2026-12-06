import { z } from 'zod'

import { buscar } from './api'

describe('buscar', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('chama a api pelo caminho /api do mesmo domínio', async () => {
    // Arrange
    const fetchFalso = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }))))
    vi.stubGlobal('fetch', fetchFalso)

    // Act
    await buscar('/saude', z.object({ ok: z.boolean() }))

    // Assert
    expect(fetchFalso).toHaveBeenCalledWith('/api/saude')
  })
})
