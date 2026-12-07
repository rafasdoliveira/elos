import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'

import { restaurarApi } from './api-falsa'

afterEach(() => {
  cleanup()
  restaurarApi()
})
