import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaDoCadastro } from './PaginaDoCadastro'
import { PaginaFila } from './PaginaFila'

// A fila substitui o painel provisório do admin (SPEC-003, CA-1)
export const rotasDosCadastros: RouteObject[] = [
  {
    path: 'admin',
    element: (
      <ComPerfil perfil="admin">
        <PaginaFila />
      </ComPerfil>
    ),
  },
  {
    path: 'admin/cadastros/:id',
    element: (
      <ComPerfil perfil="admin">
        <PaginaDoCadastro />
      </ComPerfil>
    ),
  },
]
