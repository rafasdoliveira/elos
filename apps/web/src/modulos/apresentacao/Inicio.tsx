import { lazy, Suspense } from 'react'
import { Navigate } from 'react-router'

import { estaInstalado } from '@/compartilhado/instalacao'
import { Carregando } from '@/compartilhado/paginas/Moldura'
import { painelDoPerfil, useSessao } from '@/modulos/auth'

// Em arquivo próprio: quem usa os painéis não baixa a apresentação
const PaginaDeApresentacao = lazy(() => import('./PaginaDeApresentacao'))

// "/": quem tem sessão vai ao painel do perfil; quem não tem vê a apresentação, ou o /entrar quando
// abriu o app instalado, porque quem instalou já conhece o Elos (SPEC-029, CA-1 a CA-4)
export function Inicio() {
  const sessao = useSessao()
  if (sessao.isPending) return <Espera />
  if (sessao.isSuccess) return <Navigate to={painelDoPerfil(sessao.data.perfil)} replace />
  if (estaInstalado()) return <Navigate to="/entrar" replace />
  return (
    <Suspense fallback={<Espera />}>
      <PaginaDeApresentacao />
    </Suspense>
  )
}

function Espera() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Carregando />
    </div>
  )
}
