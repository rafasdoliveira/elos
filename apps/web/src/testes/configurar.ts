import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'

import { restaurarApi } from './api-falsa'

// O jsdom não mede layout nem tem ResizeObserver, que o Checkbox do Radix usa para o tamanho
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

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
})
