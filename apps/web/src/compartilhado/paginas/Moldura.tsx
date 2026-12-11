import { CircleAlert, CircleCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

import { IconeEmCaixa } from './Icones'

// Coluna estreita, como o formulário do protótipo (1.1 · Entrar), que ocupa a largura da tela
// estreita sem rolagem horizontal (CA-28)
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
    <div className="w-full max-w-md space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="text-muted-foreground text-sm">{descricao}</p>}
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

export function Recusa({ children, aoTentar }: { children: ReactNode; aoTentar?: () => void }) {
  return (
    <div className="space-y-3">
      <div role="alert" className="text-destructive flex gap-2 text-sm">
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{children}</span>
      </div>
      {aoTentar && (
        <Button type="button" variant="outline" onClick={aoTentar}>
          Tentar de novo
        </Button>
      )}
    </div>
  )
}

// O tom de sucesso é para o que a pessoa acabou de fazer
export function Aviso({ tom, children }: { tom?: 'sucesso'; children: ReactNode }) {
  if (tom === 'sucesso') {
    return (
      <div
        role="status"
        className="bg-sucesso-suave text-sucesso flex gap-2 rounded-lg px-3 py-2.5 text-sm font-medium"
      >
        <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{children}</span>
      </div>
    )
  }
  return (
    <p role="status" className="text-sm">
      {children}
    </p>
  )
}

export function Carregando() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Carregando…</span>
      {['w-full', 'w-11/12', 'w-4/5'].map((largura) => (
        <div key={largura} aria-hidden className="flex items-center gap-3">
          <Skeleton className="bg-border size-10 shrink-0 rounded-xl motion-reduce:animate-none" />
          <Skeleton className={`bg-border h-5 ${largura} motion-reduce:animate-none`} />
        </div>
      ))}
    </div>
  )
}

// Lista sem nada: diz o que vai aparecer ali
export function Vazio({
  icone,
  titulo,
  children,
}: {
  icone: LucideIcon
  titulo?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <IconeEmCaixa icone={icone} className="size-12" />
      {titulo && <p className="font-medium">{titulo}</p>}
      <p className="text-muted-foreground max-w-sm text-sm">{children}</p>
    </div>
  )
}

const TONS = {
  sucesso: 'border-sucesso/25 bg-sucesso-suave text-sucesso',
  atencao: 'border-alerta/25 bg-alerta-suave text-alerta',
  informacao: 'border-info/25 bg-info-suave text-info',
  recusa: 'border-destructive/25 bg-destructive-suave text-foreground',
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
