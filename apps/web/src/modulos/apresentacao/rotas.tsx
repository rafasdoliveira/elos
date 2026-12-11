import type { RouteObject } from 'react-router'

import { Inicio } from './Inicio'
import { PorTrasDoElos } from './PorTrasDoElos'

export const rotasDaApresentacao: RouteObject[] = [
  { index: true, element: <Inicio /> },
  { path: 'por-tras-do-elos', element: <PorTrasDoElos /> },
]
