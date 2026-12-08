import type { ReactNode } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'

// Cartão de uma coluna, que ocupa a largura da tela estreita sem rolagem horizontal (CA-28)
export function Moldura({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao?: string
  children: ReactNode
}) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="text-2xl leading-none font-semibold">{titulo}</h1>
        {descricao && <CardDescription>{descricao}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  )
}

export function Recusa({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-destructive text-sm">
      {children}
    </p>
  )
}

export function Aviso({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm">
      {children}
    </p>
  )
}

export function Carregando() {
  return <Aviso>Carregando…</Aviso>
}

const TONS = {
  sucesso: 'border-green-200 bg-green-50 text-green-800',
  atencao: 'border-amber-200 bg-amber-50 text-amber-800',
  informacao: 'border-blue-200 bg-blue-50 text-blue-800',
  recusa: 'border-red-200 bg-red-50 text-red-800',
} as const

// Aviso com título, nas cores das telas do protótipo. A recusa é lida na hora pelo leitor de tela;
// os outros tons, quando ele terminar o que estiver lendo
export function Alerta({
  tom,
  titulo,
  children,
}: {
  tom: keyof typeof TONS
  titulo?: string
  children: ReactNode
}) {
  return (
    <Alert role={tom === 'recusa' ? 'alert' : 'status'} className={TONS[tom]}>
      {titulo && <AlertTitle>{titulo}</AlertTitle>}
      <AlertDescription className="text-current">{children}</AlertDescription>
    </Alert>
  )
}
