import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaDenuncia } from './PaginaDenuncia'
import { PaginaDenuncias } from './PaginaDenuncias'

// Telas da SPEC-022, só do admin
export const rotasDasDenuncias: RouteObject[] = [
  {
    path: 'admin/denuncias',
    element: (
      <ComPerfil perfil="admin">
        <PaginaDenuncias />
      </ComPerfil>
    ),
  },
  {
    path: 'admin/denuncias/:id',
    element: (
      <ComPerfil perfil="admin">
        <PaginaDenuncia />
      </ComPerfil>
    ),
  },
]
