import { Link, Navigate, Outlet, useNavigate } from 'react-router'

import { ErroDaApi, mensagemDoErro } from '@/compartilhado/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

import { useSair, useSessao } from './consultas'

// As telas que pedem a sessão: sem ela, o painel leva à tela de entrar (CA-5)
export function AreaDoOperador() {
  const sessao = useSessao()
  const sair = useSair()
  const navegar = useNavigate()

  if (sessao.isPending) return <p className="p-6 text-muted-foreground">Carregando…</p>
  if (sessao.isError) {
    if (sessao.error instanceof ErroDaApi && sessao.error.status === 401) {
      return <Navigate to="/entrar" replace />
    }
    // Simulador fora do ar ou erro inesperado: a tela de entrar não resolveria
    return (
      <Alert variant="destructive" className="m-6 w-auto">
        <AlertDescription>{mensagemDoErro(sessao.error)}</AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="min-h-svh bg-muted">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-6">
            <Link to="/" className="font-semibold">
              Entregas Simuladas
            </Link>
            <nav className="flex gap-4 text-sm">
              <Link to="/" className="hover:underline">
                Pedidos
              </Link>
              <Link to="/configuracao" className="hover:underline">
                Configuração
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">{sessao.data.usuario}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                sair.mutate(undefined, {
                  onSettled: () => void navegar('/entrar', { replace: true }),
                })
              }
            >
              Sair
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        <Outlet />
      </main>
    </div>
  )
}
