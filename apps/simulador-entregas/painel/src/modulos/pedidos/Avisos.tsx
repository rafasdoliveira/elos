import {
  ROTULOS_DAS_SITUACOES_DO_PEDIDO,
  ROTULOS_DO_ENVIO_DO_AVISO,
  type DetalheDoPedidoDoOperador,
} from '@elos/contratos'

import { mensagemDoErro } from '@/compartilhado/api'
import { emDataHora } from '@/compartilhado/formato'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import { useReenvio } from './consultas'

// Cada aviso ao serviço de entregas e as tentativas dele (CA-21); o esgotado pode ser reenviado
// (CA-22)
export function Avisos({ pedido }: { pedido: DetalheDoPedidoDoOperador }) {
  const reenvio = useReenvio(pedido.id)

  if (pedido.avisos.length === 0) {
    return <p className="text-muted-foreground">Nenhum aviso enviado ainda.</p>
  }

  return (
    <div className="space-y-3">
      {reenvio.isError && (
        <Alert variant="destructive">
          <AlertDescription>{mensagemDoErro(reenvio.error)}</AlertDescription>
        </Alert>
      )}
      <ul className="space-y-3">
        {pedido.avisos.map((aviso) => (
          <li
            key={aviso.id}
            aria-label={`Aviso: ${ROTULOS_DAS_SITUACOES_DO_PEDIDO[aviso.situacao]}`}
            className="space-y-2 rounded-lg border p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-medium">
                  {ROTULOS_DAS_SITUACOES_DO_PEDIDO[aviso.situacao]}
                </span>
                <span className="text-sm text-muted-foreground">{emDataHora(aviso.em)}</span>
                <Badge variant={aviso.envio === 'esgotado' ? 'destructive' : 'secondary'}>
                  {ROTULOS_DO_ENVIO_DO_AVISO[aviso.envio]}
                </Badge>
              </div>
              {aviso.envio === 'esgotado' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => reenvio.mutate(aviso.id)}
                  disabled={reenvio.isPending}
                >
                  Reenviar
                </Button>
              )}
            </div>
            {aviso.proximaEm && (
              <p className="text-sm text-muted-foreground">
                Próxima tentativa: {emDataHora(aviso.proximaEm)}
              </p>
            )}
            {aviso.tentativas.length > 0 && (
              <ol className="space-y-1 text-sm">
                {aviso.tentativas.map((tentativa) => (
                  <li key={tentativa.numero}>
                    Tentativa {tentativa.numero} · {emDataHora(tentativa.em)} ·{' '}
                    {tentativa.status === null ? 'Sem resposta' : `Status ${tentativa.status}`}
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
