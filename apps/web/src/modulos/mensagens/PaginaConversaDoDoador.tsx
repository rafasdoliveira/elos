import { Link, useParams } from 'react-router'

import { Card, CardContent, CardHeader } from '@/components/ui/card'

import { Conversa } from './Conversa'

// Tela 5.5: o doador chega à conversa pela oferta aceita (SPEC-013, CA-2)
export function PaginaConversaDoDoador() {
  const { id = '' } = useParams()
  return (
    <Card className="w-full max-w-3xl">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl leading-none font-semibold">Retirada da doação</h1>
        <Link to="/doador" className="text-sm underline underline-offset-4">
          Voltar ao painel
        </Link>
      </CardHeader>
      <CardContent>
        <Conversa lado={{ tipo: 'oferta', id }} />
      </CardContent>
    </Card>
  )
}
