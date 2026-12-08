import type { RouteObject } from 'react-router'

import { ErroNaPagina } from '@/compartilhado/paginas/ErroNaPagina'
import { Layout } from '@/compartilhado/paginas/Layout'
import { NaoEncontrado } from '@/compartilhado/paginas/NaoEncontrado'
import { rotasDaAuth } from '@/modulos/auth'
import { rotasDaSaude } from '@/modulos/saude/rotas'

// Cada módulo declara as rotas no próprio rotas.tsx; aqui só se juntam (ADR-013)
export const rotas: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    errorElement: <ErroNaPagina />,
    children: [...rotasDaAuth, ...rotasDaSaude, { path: '*', element: <NaoEncontrado /> }],
  },
]
