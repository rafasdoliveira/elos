import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaPontuacao } from './PaginaPontuacao'

// Tela da SPEC-021, só do admin
export const rotasDaPontuacao: RouteObject[] = [
  {
    path: 'admin/pontuacao',
    element: (
      <ComPerfil perfil="admin">
        <PaginaPontuacao />
      </ComPerfil>
    ),
  },
]
