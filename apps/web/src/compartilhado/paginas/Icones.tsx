import type { CategoriaDaOferta } from '@elos/contratos'
import { Apple, Droplets, type LucideIcon, Package, Pill, SprayCan } from 'lucide-react'

import { cn } from '@/lib/utils'

const ICONES: Record<CategoriaDaOferta, LucideIcon> = {
  alimentos: Apple,
  higiene: Droplets,
  limpeza: SprayCan,
  outros: Package,
  medicamentos: Pill,
}

export function IconeEmCaixa({
  icone: Icone,
  className,
}: {
  icone: LucideIcon
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'bg-sucesso-suave text-sucesso flex size-10 shrink-0 items-center justify-center rounded-xl',
        className,
      )}
    >
      <Icone className="size-5" />
    </span>
  )
}

// Só reforça: a categoria também aparece escrita
export function IconeDaCategoria({ categoria }: { categoria: CategoriaDaOferta }) {
  return <IconeEmCaixa icone={ICONES[categoria]} />
}
