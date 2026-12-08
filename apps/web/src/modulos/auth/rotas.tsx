import type { RouteObject } from 'react-router'

import { PaginaConfirmarEmail } from './PaginaConfirmarEmail'
import { PaginaEntrar } from './PaginaEntrar'
import { PaginaNovaSenha } from './PaginaNovaSenha'
import { PaginaRecuperarSenha } from './PaginaRecuperarSenha'
import { Inicio, Painel } from './Paineis'

export const rotasDaAuth: RouteObject[] = [
  { index: true, element: <Inicio /> },
  { path: 'entrar', element: <PaginaEntrar /> },
  { path: 'confirmar-email', element: <PaginaConfirmarEmail /> },
  { path: 'recuperar-senha', element: <PaginaRecuperarSenha /> },
  { path: 'nova-senha', element: <PaginaNovaSenha /> },
  { path: 'doador', element: <Painel perfil="empresa" /> },
  { path: 'instituicao', element: <Painel perfil="instituicao" /> },
  { path: 'admin', element: <Painel perfil="admin" /> },
]
