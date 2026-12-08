import type { RouteObject } from 'react-router'

import { PaginaCadastro } from './PaginaCadastro'
import { PaginaCadastroEmAnalise } from './PaginaCadastroEmAnalise'

export const rotasDosDoadores: RouteObject[] = [
  { path: 'cadastro', element: <PaginaCadastro /> },
  { path: 'cadastro/em-analise', element: <PaginaCadastroEmAnalise /> },
]
