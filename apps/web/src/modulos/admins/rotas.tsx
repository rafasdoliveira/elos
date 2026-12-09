import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaAdministradores } from './PaginaAdministradores'
import { PaginaConvite } from './PaginaConvite'

// Telas da SPEC-009: a do admin e a de quem recebeu o convite, ainda sem conta
export const rotasDosAdmins: RouteObject[] = [
  {
    path: 'admin/administradores',
    element: (
      <ComPerfil perfil="admin">
        <PaginaAdministradores />
      </ComPerfil>
    ),
  },
  { path: 'convite', element: <PaginaConvite /> },
]
