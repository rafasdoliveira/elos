import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaAuditoria } from './PaginaAuditoria'
import { PaginaAuditoriaDaConexao } from './PaginaAuditoriaDaConexao'

// A visão do admin sobre ofertas, necessidades e conexões (SPEC-032 e SPEC-033)
export const rotasDaAdministracao: RouteObject[] = [
  {
    path: 'admin/auditoria',
    element: (
      <ComPerfil perfil="admin">
        <PaginaAuditoria />
      </ComPerfil>
    ),
  },
  {
    path: 'admin/auditoria/conexoes/:id',
    element: (
      <ComPerfil perfil="admin">
        <PaginaAuditoriaDaConexao />
      </ComPerfil>
    ),
  },
]
