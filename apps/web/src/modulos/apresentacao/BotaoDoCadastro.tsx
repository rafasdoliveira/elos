import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { CADASTROS } from './links'

const VISUAIS = {
  cheio: 'bg-primary text-primary-foreground hover:bg-floresta',
  destaque: 'bg-sol text-mata hover:bg-white',
  contorno: 'bg-transparent text-white ring-2 ring-inset ring-white/60 hover:bg-white/10',
} as const

export function BotaoDoCadastro({
  tipo,
  visual,
}: {
  tipo: keyof typeof CADASTROS
  visual: keyof typeof VISUAIS
}) {
  const { rotulo, caminho } = CADASTROS[tipo]
  return (
    <Button
      asChild
      className={cn(
        'h-14 rounded-lg px-6 text-lg font-bold outline-offset-4 focus-visible:outline-2 focus-visible:outline-current max-sm:w-full',
        VISUAIS[visual],
      )}
    >
      <Link to={caminho}>{rotulo}</Link>
    </Button>
  )
}
