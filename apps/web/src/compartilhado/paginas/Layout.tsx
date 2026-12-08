import type { ReactNode } from 'react'
import { Outlet } from 'react-router'

// Sem filhos, mostra a rota da vez; a página de erro passa o próprio conteúdo
export function Layout({ children }: { children?: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">{children ?? <Outlet />}</main>
  )
}
