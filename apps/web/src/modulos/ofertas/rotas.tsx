import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaNovaOferta } from './PaginaNovaOferta'
import { PainelDoDoador } from './PainelDoDoador'

// O painel do doador ganha a entrada para publicar oferta (SPEC-007)
export const rotasDasOfertas: RouteObject[] = [
  {
    path: 'doador',
    element: (
      <ComPerfil perfil="empresa">
        <PainelDoDoador />
      </ComPerfil>
    ),
  },
  {
    path: 'doador/ofertas/nova',
    element: (
      <ComPerfil perfil="empresa">
        <PaginaNovaOferta />
      </ComPerfil>
    ),
  },
]
