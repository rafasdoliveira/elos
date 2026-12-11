import { useId, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const LARGURA = 'mx-auto w-full max-w-6xl px-5 sm:px-8'

// Faixa da apresentação, nomeada pelo próprio título (SPEC-029, CA-20).
export function Secao({
  id,
  faixa,
  children,
}: {
  id?: string
  faixa?: string
  children: (titulo: string) => ReactNode
}) {
  const titulo = useId()
  return (
    <section id={id} aria-labelledby={titulo} className={faixa}>
      <div className={cn(LARGURA, 'py-16 lg:py-28')}>{children(titulo)}</div>
    </section>
  )
}

export function Titulo({
  id,
  className,
  children,
}: {
  id: string
  className?: string
  children: ReactNode
}) {
  return (
    <h2
      id={id}
      className={cn(
        'text-3xl leading-[1.08] font-bold tracking-tight sm:text-4xl lg:text-5xl',
        className,
      )}
    >
      {children}
    </h2>
  )
}
