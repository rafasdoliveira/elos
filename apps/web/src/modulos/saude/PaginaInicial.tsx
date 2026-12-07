import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { SituacaoDaApi } from './SituacaoDaApi'

export function PaginaInicial() {
  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">Elos</CardTitle>
        <CardDescription>
          Doações de estabelecimentos para instituições sociais, nas frentes de alimentação, saúde e
          assistência social.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SituacaoDaApi />
      </CardContent>
    </Card>
  )
}
