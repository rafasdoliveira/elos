import '@testing-library/jest-dom/vitest'
import { onlineManager } from '@tanstack/react-query'
import { cleanup } from '@testing-library/react'

import { restaurarApi } from './api-falsa'

// O jsdom não mede layout nem tem ResizeObserver, que o Checkbox do Radix usa para o tamanho
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// O jsdom não rola a página: o scrollTo dele só avisa que não existe
window.scrollTo = () => {}

// O jsdom também não tem matchMedia, que a barra lateral usa para saber se a tela é estreita
window.matchMedia ??= (consulta: string) =>
  ({
    matches: false,
    media: consulta,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }) as MediaQueryList

afterEach(() => {
  cleanup()
  restaurarApi()
  // A conexão e o que o app guarda no aparelho são do navegador inteiro, não de um teste
  onlineManager.setOnline(true)
  localStorage.clear()
})
