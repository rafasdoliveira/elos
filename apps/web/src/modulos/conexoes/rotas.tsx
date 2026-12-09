import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaProposta } from './PaginaProposta'
import { PaginaPropostas } from './PaginaPropostas'
import { PainelDaInstituicao } from './PainelDaInstituicao'

// O painel da instituição ganha a entrada das propostas, com o contador (SPEC-011)
export const rotasDasConexoes: RouteObject[] = [
  {
    path: 'instituicao',
    element: (
      <ComPerfil perfil="instituicao">
        <PainelDaInstituicao />
      </ComPerfil>
    ),
  },
  {
    path: 'instituicao/propostas',
    element: (
      <ComPerfil perfil="instituicao">
        <PaginaPropostas />
      </ComPerfil>
    ),
  },
  {
    path: 'instituicao/propostas/:id',
    element: (
      <ComPerfil perfil="instituicao">
        <PaginaProposta />
      </ComPerfil>
    ),
  },
]
