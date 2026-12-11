import type { RouteObject } from 'react-router'

import { PaginaConfirmarEmail } from './PaginaConfirmarEmail'
import { PaginaEntrar } from './PaginaEntrar'
import { PaginaNovaSenha } from './PaginaNovaSenha'
import { PaginaRecuperarSenha } from './PaginaRecuperarSenha'

export const rotasDaAuth: RouteObject[] = [
  { path: 'entrar', element: <PaginaEntrar /> },
  { path: 'confirmar-email', element: <PaginaConfirmarEmail /> },
  { path: 'recuperar-senha', element: <PaginaRecuperarSenha /> },
  { path: 'nova-senha', element: <PaginaNovaSenha /> },
]
