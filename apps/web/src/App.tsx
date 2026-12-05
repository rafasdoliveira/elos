import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SituacaoDaApi } from '@/modulos/saude/SituacaoDaApi'

export default function App() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Prato Cheio</CardTitle>
          <CardDescription>
            Doações de estabelecimentos para instituições sociais, nas frentes de alimentação, saúde
            e assistência social.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SituacaoDaApi />
        </CardContent>
      </Card>
    </main>
  )
}
