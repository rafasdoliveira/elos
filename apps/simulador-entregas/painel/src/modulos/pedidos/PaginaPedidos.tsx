import { ROTULOS_DAS_SITUACOES_DO_PEDIDO, type PedidosDoOperador } from '@elos/contratos'
import { Link } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { emDataHora, emReais, ROTULOS_DOS_VEICULOS } from '@/compartilhado/formato'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import { usePedidos } from './consultas'

const CARTOES: { chave: keyof PedidosDoOperador['metricas']; titulo: string }[] = [
  { chave: 'emAndamento', titulo: 'Em andamento' },
  { chave: 'entregues', titulo: 'Entregues' },
  { chave: 'comFalha', titulo: 'Com falha' },
  { chave: 'avisosEsgotados', titulo: 'Avisos esgotados' },
]

// Tela 6.1: os pedidos recebidos do serviço de entregas, sem dado das partes (SPEC-024)
export function PaginaPedidos() {
  const consulta = usePedidos()

  if (consulta.isPending) return <p className="text-muted-foreground">Carregando pedidos…</p>
  if (consulta.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{mensagemDoErro(consulta.error)}</AlertDescription>
      </Alert>
    )
  }

  const [primeira] = consulta.data.pages
  // A paginação é por deslocamento: um pedido que chega entre as páginas empurra a lista, e o último
  // de uma página volta no começo da seguinte
  const pedidos = [
    ...new Map(
      consulta.data.pages.flatMap((pagina) => pagina.pedidos).map((pedido) => [pedido.id, pedido]),
    ).values(),
  ]

  return (
    <>
      <h1 className="text-2xl font-semibold">Pedidos</h1>
      <section aria-label="Métricas" className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {CARTOES.map(({ chave, titulo }) => (
          <Card key={chave}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">{titulo}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold" aria-label={titulo}>
                {primeira.metricas[chave]}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>
      {pedidos.length === 0 ? (
        <p className="text-muted-foreground">Nenhum pedido recebido ainda.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-background">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Pedido</th>
                <th className="p-3 font-medium">Situação</th>
                <th className="p-3 font-medium">Veículo</th>
                <th className="p-3 font-medium">Valor</th>
                <th className="p-3 font-medium">Recebido em</th>
                <th className="p-3 font-medium">Última mudança</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((pedido) => (
                <tr key={pedido.id} className="border-b last:border-0">
                  <td className="p-3 font-mono">
                    <Link
                      to={`/pedidos/${pedido.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {pedido.id}
                    </Link>
                  </td>
                  <td className="p-3">{ROTULOS_DAS_SITUACOES_DO_PEDIDO[pedido.situacao]}</td>
                  <td className="p-3">{ROTULOS_DOS_VEICULOS[pedido.veiculo]}</td>
                  <td className="p-3">{emReais(pedido.valorEmCentavos)}</td>
                  <td className="p-3">{emDataHora(pedido.recebidoEm)}</td>
                  <td className="p-3">{emDataHora(pedido.situacaoDesde)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {consulta.hasNextPage && (
        <Button
          variant="outline"
          onClick={() => void consulta.fetchNextPage()}
          disabled={consulta.isFetchingNextPage}
        >
          Mostrar mais
        </Button>
      )}
    </>
  )
}
