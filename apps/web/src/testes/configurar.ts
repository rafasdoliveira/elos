import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'

import { restaurarApi } from './api-falsa'

// O jsdom não mede layout nem tem ResizeObserver, que o Checkbox do Radix usa para o tamanho
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(() => {
  cleanup()
  restaurarApi()
})
