import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

const TONS = {
  sucesso: 'bg-sucesso-suave text-sucesso',
  alerta: 'bg-alerta-suave text-alerta',
  info: 'bg-info-suave text-info',
  neutro: 'bg-muted text-foreground/80',
} as const

export type TomDaSituacao = keyof typeof TONS

// Situação de uma oferta, proposta ou entrega. O mesmo estado tem a mesma cor em todas as telas
export function Situacao({
  tom,
  icone: Icone,
  className,
  children,
}: {
  tom: TomDaSituacao
  icone: LucideIcon
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        TONS[tom],
        className,
      )}
    >
      <Icone aria-hidden className="size-3.5 shrink-0" />
      <span>{children}</span>
    </span>
  )
}
