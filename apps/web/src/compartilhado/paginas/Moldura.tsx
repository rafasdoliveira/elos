import type { ReactNode } from 'react'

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
