import type { Perfil } from '@elos/contratos'
import { Link, useLocation } from 'react-router'

import { cn } from '@/lib/utils'
import { usePropostasPendentes } from '@/modulos/conexoes'

import { ativo, ITENS } from './itens'

// No celular, a instituição e o doador trocam de página com o polegar, sem abrir o menu
export function BarraInferior({ perfil }: { perfil: Perfil }) {
  const { pathname } = useLocation()
  return (
    <nav
      aria-label="Menu"
      className="bg-background fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {ITENS[perfil].map((item) => {
        const marcado = ativo(pathname, item)
        return (
          <Link
            key={item.destino}
            to={item.destino}
            aria-current={marcado ? 'page' : undefined}
            className={cn(
              'focus-visible:ring-ring relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset',
              marcado ? 'text-primary font-semibold' : 'text-muted-foreground',
            )}
          >
            <span className="relative">
              <item.icone aria-hidden className="size-5" />
              {item.destino === '/instituicao/propostas' && <Contador />}
            </span>
            {item.rotuloCurto ?? item.rotulo}
          </Link>
        )
      })}
    </nav>
  )
}

function Contador() {
  const pendentes = usePropostasPendentes()
  if (pendentes === 0) return null
  return (
    <span
      aria-label={`${pendentes} aguardando resposta`}
      className="bg-primary text-primary-foreground absolute -top-1.5 left-3.5 min-w-4 rounded-full px-1 text-center text-[11px] leading-4 font-semibold"
    >
      {pendentes}
    </span>
  )
}
