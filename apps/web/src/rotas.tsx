import type { RouteObject } from 'react-router'

import { ErroNaPagina } from '@/compartilhado/paginas/ErroNaPagina'
import { NaoEncontrado } from '@/compartilhado/paginas/NaoEncontrado'
import { Termos } from '@/compartilhado/paginas/Termos'
import { rotasDosAdmins } from '@/modulos/admins'
import { rotasDaAdministracao } from '@/modulos/administracao'
import { rotasDaApresentacao } from '@/modulos/apresentacao'
import { rotasDaAuth } from '@/modulos/auth'
import { rotasDosCadastros } from '@/modulos/cadastros'
import { rotasDasConexoes } from '@/modulos/conexoes'
import { rotasDasDenuncias } from '@/modulos/denuncias'
import { rotasDosDoadores } from '@/modulos/doadores'
import { rotasDasMensagens } from '@/modulos/mensagens'
import { Raiz } from '@/modulos/navegacao'
import { rotasDasNecessidades } from '@/modulos/necessidades'
import { rotasDasOfertas } from '@/modulos/ofertas'
import { rotasDaPontuacao } from '@/modulos/pontuacao'
import { rotasDaSaude } from '@/modulos/saude/rotas'

// Cada módulo declara as rotas no próprio rotas.tsx; aqui só se juntam (ADR-013)
export const rotas: RouteObject[] = [
  {
    path: '/',
    element: <Raiz />,
    errorElement: <ErroNaPagina />,
    children: [
      ...rotasDaApresentacao,
      ...rotasDaAuth,
      ...rotasDosAdmins,
      ...rotasDaAdministracao,
      ...rotasDaPontuacao,
      ...rotasDasDenuncias,
      ...rotasDosCadastros,
      ...rotasDosDoadores,
      ...rotasDasOfertas,
      ...rotasDasNecessidades,
      ...rotasDasConexoes,
      ...rotasDasMensagens,
      ...rotasDaSaude,
      { path: 'termos', element: <Termos /> },
      { path: '*', element: <NaoEncontrado /> },
    ],
  },
]
