import { Utensils } from 'lucide-react'

import { dispensarConvite, useConviteDeInstalacao } from '@/compartilhado/instalacao'
import { Button } from '@/components/ui/button'

// Tela 5.1: só aparece quando o navegador oferece a instalação. "Agora não" vale até a próxima
// visita, porque o navegador volta a oferecer
export function ConviteDeInstalacao() {
  const convite = useConviteDeInstalacao()
  if (!convite) return null
  return (
    <aside
      aria-label="Instalar o Elos"
      className="bg-card flex flex-wrap items-center gap-3 rounded-xl border p-3"
    >
      <span className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
        <Utensils aria-hidden className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-semibold">Instalar o Elos</p>
        <p className="text-muted-foreground text-sm">Abra pela tela inicial do celular.</p>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() => {
            void convite.prompt()
            dispensarConvite()
          }}
        >
          Instalar
        </Button>
        <Button size="sm" variant="ghost" onClick={dispensarConvite}>
          Agora não
        </Button>
      </div>
    </aside>
  )
}
