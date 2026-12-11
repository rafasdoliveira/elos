import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'

import { LinkDeTexto } from './LinkDeTexto'

export function NaoEncontrado() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <h1 className="text-2xl font-semibold tracking-tight">Página não encontrada</h1>
        <CardDescription>O endereço pode estar errado ou a página pode ter mudado.</CardDescription>
      </CardHeader>
      <CardContent>
        <LinkDeTexto to="/" className="text-sm">
          Voltar para o início
        </LinkDeTexto>
      </CardContent>
    </Card>
  )
}
