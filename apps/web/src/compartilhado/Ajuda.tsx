import { Info } from 'lucide-react'
import { useState } from 'react'

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

// Explicação de um campo. O tooltip do Radix abre pelo mouse e pelo foco, mas não pelo toque:
// o clique alterna o estado, para a ajuda abrir também no celular
export function Ajuda({ sobre, children }: { sobre: string; children: string }) {
  const [aberta, setAberta] = useState(false)
  return (
    <TooltipProvider>
      <Tooltip open={aberta} onOpenChange={setAberta}>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`Sobre ${sobre}`}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex size-6 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
            onClick={() => setAberta((atual) => !atual)}
          >
            <Info className="size-4" aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-sm leading-snug">{children}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
