// Service worker do Elos (SPEC-018, ADR-029). Guarda só os arquivos do app, para ele abrir sem
// conexão. Nada de /api passa por aqui: o que a api respondeu fica com o app, com validade de 24 h
const CACHE = 'elos-app-v1'

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')))
  self.skipWaiting()
})

// Caches de versões antigas deste arquivo saem na ativação
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

function guardarNoCache(chave, resposta) {
  if (!resposta.ok) return
  const copia = resposta.clone()
  // O cache é só para abrir sem conexão: sem espaço ou com o cache apagado, a resposta segue sem ele
  caches
    .open(CACHE)
    .then((cache) => cache.put(chave, copia))
    .catch(() => {})
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request
  const url = new URL(pedido.url)
  if (pedido.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return

  // A página vem da rede antes do cache: com conexão, a versão nova aparece na mesma abertura
  // (CA-11). Toda rota do app devolve o mesmo index.html, guardado numa entrada só
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          guardarNoCache('/', resposta)
          return resposta
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  // Os arquivos de /assets têm o hash no nome: o do cache nunca fica velho
  evento.respondWith(
    caches.match(pedido).then(
      (guardada) =>
        guardada ??
        fetch(pedido).then((resposta) => {
          guardarNoCache(pedido, resposta)
          return resposta
        }),
    ),
  )
})
