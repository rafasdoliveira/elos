import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaEditarNecessidade, PaginaNovaNecessidade } from './PaginaFormularioDaNecessidade'
import { PaginaNecessidades } from './PaginaNecessidades'

// Telas da instituição da SPEC-006
export const rotasDasNecessidades: RouteObject[] = [
  {
    path: 'instituicao/necessidades',
    element: (
      <ComPerfil perfil="instituicao">
        <PaginaNecessidades />
      </ComPerfil>
    ),
  },
  {
    path: 'instituicao/necessidades/nova',
    element: (
      <ComPerfil perfil="instituicao">
        <PaginaNovaNecessidade />
      </ComPerfil>
    ),
  },
  {
    path: 'instituicao/necessidades/:id/editar',
    element: (
      <ComPerfil perfil="instituicao">
        <PaginaEditarNecessidade />
      </ComPerfil>
    ),
  },
]
