import { isRouteErrorResponse, useRouteError } from 'react-router'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { ErroDaApi } from '../api'
import { Layout } from './Layout'
import { LinkDeTexto } from './LinkDeTexto'
import { NaoEncontrado } from './NaoEncontrado'

// errorElement da rota raiz: pega o que uma página ou um loader lançar, sem mostrar o erro cru
export function ErroNaPagina() {
  const erro = useRouteError()

  if (isRouteErrorResponse(erro) && erro.status === 404) {
    return (
      <Layout>
        <NaoEncontrado />
      </Layout>
    )
  }

  const codigoParaOSuporte = erro instanceof ErroDaApi ? erro.traceId : undefined

  return (
    <Layout>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Algo deu errado</CardTitle>
          <CardDescription>
            Não foi possível mostrar esta página. Tente de novo em alguns minutos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {codigoParaOSuporte && <p>Código para o suporte: {codigoParaOSuporte}</p>}
          <LinkDeTexto to="/" className="text-sm">
            Voltar para o início
          </LinkDeTexto>
        </CardContent>
      </Card>
    </Layout>
  )
}
