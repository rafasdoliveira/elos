import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaEntregaDaOferta } from './PaginaEntregaDaOferta'
import { PaginaEntregasERetiradas } from './PaginaEntregasERetiradas'
import { PaginaNovaOferta } from './PaginaNovaOferta'
import { PainelDoDoador } from './PainelDoDoador'

// O painel do doador ganha a entrada para publicar oferta (SPEC-007) e as entregas (SPEC-028)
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
  {
    path: 'doador/entregas',
    element: (
      <ComPerfil perfil="empresa">
        <PaginaEntregasERetiradas />
      </ComPerfil>
    ),
  },
  {
    path: 'doador/ofertas/:id/entrega',
    element: (
      <ComPerfil perfil="empresa">
        <PaginaEntregaDaOferta />
      </ComPerfil>
    ),
  },
]
