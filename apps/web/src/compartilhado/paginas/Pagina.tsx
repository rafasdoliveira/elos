import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

// Página de largura cheia, como as telas do protótipo: cabeçalho com o título e as ações, e o
// conteúdo abaixo. Os formulários usam a largura estreita, para os campos não esticarem
export function Pagina({ estreita, children }: { estreita?: boolean; children: ReactNode }) {
  return (
    <div className={cn('w-full space-y-6', estreita ? 'max-w-2xl' : 'max-w-5xl')}>{children}</div>
  )
}

export function CabecalhoDaPagina({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <header className={cn('flex flex-wrap items-center justify-between gap-4', className)}>
      {children}
    </header>
  )
}

export function TituloDaPagina({ children }: { children: ReactNode }) {
  return <h1 className="text-3xl font-semibold tracking-tight">{children}</h1>
}

export function DescricaoDaPagina({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground mt-1 text-sm">{children}</p>
}

export function ConteudoDaPagina({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return <div className={cn('space-y-4', className)}>{children}</div>
}

// O que espera uma ação da pessoa vem neste bloco, no topo da tela
export function Destaque({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'bg-destaque text-destaque-foreground flex flex-col gap-3 rounded-2xl p-4 sm:p-5',
        className,
      )}
      {...props}
    />
  )
}

// Cartão de seção dentro da página (tabelas e listas do protótipo)
export function Secao({ className, children, ...props }: React.ComponentProps<'section'>) {
  return (
    <section
      className={cn(
        'bg-card space-y-4 rounded-xl border p-4 shadow-sm sm:p-6 empty:hidden',
        className,
      )}
      {...props}
    >
      {children}
    </section>
  )
}
