import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/utils'

// Link de texto solto (Voltar, etc.): alvo de pelo menos 24 px, como o checklist de interface pede
export function LinkDeTexto({
  to,
  children,
  className,
}: {
  to: string
  children: ReactNode
  className?: string
}) {
  return (
    <Link
      to={to}
      className={cn('inline-flex min-h-6 items-center underline underline-offset-4', className)}
    >
      {children}
    </Link>
  )
}
