import { WifiOff } from 'lucide-react'

import { horaEmFortaleza } from '@/compartilhado/horario'
import { useConectado } from '@/compartilhado/guardados'

// Textos das telas sem conexão (protótipo 5.9, SPEC-018)
export function AvisoSemConexao({ em }: { em: string }) {
  return (
    <p role="status" className="bg-muted flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
      <WifiOff aria-hidden className="size-4 shrink-0" />
      Sem conexão. Mostrando dados de {horaEmFortaleza(em)}.
    </p>
  )
}

export function SemDadosGuardados() {
  return (
    <p role="status" className="bg-muted flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
      <WifiOff aria-hidden className="size-4 shrink-0" />
      Sem conexão e sem dados guardados nas últimas 24 horas.
    </p>
  )
}

// Fica ao lado das ações que só valem no servidor; some quando a conexão volta (CA-6)
export function PrecisaDeConexao() {
  const conectado = useConectado()
  if (conectado) return null
  return (
    <p className="text-muted-foreground text-sm">
      Aceitar, recusar e enviar mensagens precisam de conexão. A resposta a uma proposta só vale
      quando chega ao servidor, dentro do prazo.
    </p>
  )
}
