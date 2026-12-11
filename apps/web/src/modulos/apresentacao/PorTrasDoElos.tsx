import { lazy, Suspense } from 'react'

import { Espera } from './Espera'

const PaginaPorTrasDoElos = lazy(() => import('./PaginaPorTrasDoElos'))

export function PorTrasDoElos() {
  return (
    <Suspense fallback={<Espera />}>
      <PaginaPorTrasDoElos />
    </Suspense>
  )
}
