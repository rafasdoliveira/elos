import { Link } from 'react-router'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function NaoEncontrado() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Página não encontrada</CardTitle>
        <CardDescription>O endereço pode estar errado ou a página pode ter mudado.</CardDescription>
      </CardHeader>
      <CardContent>
        <Link to="/" className="text-sm underline underline-offset-4">
          Voltar para o início
        </Link>
      </CardContent>
    </Card>
  )
}
