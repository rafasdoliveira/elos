import pagina from '../index.html?raw'
import manifestoBruto from '../public/manifest.webmanifest?raw'
import codigoDoServiceWorker from '../public/sw.js?raw'
import principal from './main.tsx?raw'

// O manifesto e o service worker são arquivos de public/, servidos como estão (SPEC-018)
const ICONES = Object.keys(import.meta.glob('../public/icones/*.png'))

type Ouvinte = (evento: unknown) => void

// Carrega o sw.js num contexto isolado, com o self, o fetch e o caches falsos, e devolve o ouvinte
// do fetch para o teste disparar pedidos
function carregarServiceWorker() {
  const ouvintes: Record<string, Ouvinte> = {}
  const cache = { add: vi.fn(), put: vi.fn() }
  const caches = {
    open: vi.fn(() => Promise.resolve(cache)),
    match: vi.fn(() => Promise.resolve(undefined)),
    keys: vi.fn(() => Promise.resolve([])),
    delete: vi.fn(),
  }
  const fetch = vi.fn(() => Promise.resolve({ ok: true, clone: () => ({}) }))
  const self = {
    location: { origin: 'https://elos.exemplo' },
    addEventListener: (tipo: string, ouvinte: Ouvinte) => (ouvintes[tipo] = ouvinte),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  }
  // O sw.js roda com o self, o caches e o fetch dados aqui, não com os do jsdom
  new Function('self', 'caches', 'fetch', codigoDoServiceWorker)(self, caches, fetch)
  function pedir(caminho: string, mode = 'cors', method = 'GET') {
    const respondWith = vi.fn()
    ouvintes.fetch?.({
      request: { url: `https://elos.exemplo${caminho}`, mode, method },
      respondWith,
    })
    return respondWith
  }
  return { pedir, fetch, caches }
}

describe('PWA (SPEC-018)', () => {
  it('CA-1 · o manifesto tem o nome, os ícones, a cor e a exibição de app instalado', () => {
    // Act
    const manifesto = JSON.parse(manifestoBruto)

    // Assert
    expect(manifesto).toMatchObject({
      name: 'Elos',
      display: 'standalone',
      theme_color: '#008236',
      start_url: '/',
    })
    const tamanhos = manifesto.icons.map((icone: { sizes: string }) => icone.sizes)
    expect(tamanhos).toEqual(expect.arrayContaining(['192x192', '512x512']))
    for (const icone of manifesto.icons) {
      expect(ICONES).toContain(`../public${icone.src}`)
    }
  })

  it('CA-1 · a página liga o manifesto e o main.tsx registra o service worker', () => {
    // Assert
    expect(pagina).toContain('<link rel="manifest" href="/manifest.webmanifest" />')
    expect(principal).toContain('registrarServiceWorker()')
  })

  it('CA-10 · o service worker não responde nenhum pedido à api', () => {
    // Arrange
    const sw = carregarServiceWorker()

    // Act
    const respondeu = sw.pedir('/api/propostas')

    // Assert
    expect(respondeu).not.toHaveBeenCalled()
  })

  it('CA-11 · a página vem da rede antes do cache', () => {
    // Arrange
    const sw = carregarServiceWorker()

    // Act
    const respondeu = sw.pedir('/instituicao/propostas', 'navigate')

    // Assert
    expect(respondeu).toHaveBeenCalledOnce()
    expect(sw.fetch).toHaveBeenCalledOnce()
    expect(sw.caches.match).not.toHaveBeenCalled()
  })

  it('os arquivos do app vêm do cache', () => {
    // Arrange
    const sw = carregarServiceWorker()

    // Act
    const respondeu = sw.pedir('/assets/index-abc123.js')

    // Assert
    expect(respondeu).toHaveBeenCalledOnce()
    expect(sw.caches.match).toHaveBeenCalledOnce()
  })

  it('o envio de dados não passa pelo service worker', () => {
    // Arrange
    const sw = carregarServiceWorker()

    // Act
    const respondeu = sw.pedir('/instituicao', 'navigate', 'POST')

    // Assert
    expect(respondeu).not.toHaveBeenCalled()
  })
})
