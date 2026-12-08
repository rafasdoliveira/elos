import type { RouteObject } from 'react-router'

import { PaginaInicial } from './PaginaInicial'

// Situação da api, para conferir o deploy; o início (/) é do módulo auth
export const rotasDaSaude: RouteObject[] = [{ path: 'situacao', element: <PaginaInicial /> }]
