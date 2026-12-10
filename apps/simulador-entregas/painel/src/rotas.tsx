import { Navigate, type RouteObject } from 'react-router'

import { PaginaConfiguracao } from '@/modulos/configuracao'
import { PaginaPedido, PaginaPedidos } from '@/modulos/pedidos'
import { AreaDoOperador, PaginaEntrar } from '@/modulos/sessao'

// Os caminhos não levam o /painel: ele é o basename do router (main.tsx)
export const rotas: RouteObject[] = [
  { path: '/entrar', element: <PaginaEntrar /> },
  {
    element: <AreaDoOperador />,
    children: [
      { index: true, element: <PaginaPedidos /> },
      { path: 'pedidos/:id', element: <PaginaPedido /> },
      { path: 'configuracao', element: <PaginaConfiguracao /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]
