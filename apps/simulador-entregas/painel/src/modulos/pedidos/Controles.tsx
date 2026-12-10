import { MENSAGEM_DO_PEDIDO_TERMINADO, type DetalheDoPedidoDoOperador } from '@elos/contratos'
import { useState } from 'react'

import { mensagemDoErro } from '@/compartilhado/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { useControle } from './consultas'
import { podeAvancar } from './situacao'

// Só os controles que valem para a situação do pedido (CA-19); o servidor confere de novo (CA-20)
export function Controles({ pedido }: { pedido: DetalheDoPedidoDoOperador }) {
  const controle = useControle(pedido.id)
  const [cancelando, setCancelando] = useState(false)

  // O alerta fica também no pedido que terminou: o 409 do CA-20 vem quase sempre do relógio, que
  // levou o pedido a uma situação final
  const alerta = controle.isError && (
    <Alert variant="destructive">
      <AlertDescription>{mensagemDoErro(controle.error)}</AlertDescription>
    </Alert>
  )

  if (!podeAvancar(pedido.situacao)) {
    return (
      <div className="space-y-3">
        {alerta}
        <p className="text-muted-foreground">{MENSAGEM_DO_PEDIDO_TERMINADO}</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {alerta}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => controle.mutate('avanco')} disabled={controle.isPending}>
          Avançar situação
        </Button>
        {pedido.situacao === 'recebido' && (
          <Button
            variant="outline"
            onClick={() => controle.mutate('sem-entregador')}
            disabled={controle.isPending}
          >
            Simular sem entregador
          </Button>
        )}
        {pedido.situacao === 'entregador-designado' && (
          <Button
            variant="outline"
            onClick={() => setCancelando(true)}
            disabled={controle.isPending}
          >
            Simular cancelamento
          </Button>
        )}
      </div>
      <Dialog open={cancelando} onOpenChange={setCancelando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Simular cancelamento</DialogTitle>
            <DialogDescription>
              Cancelar o pedido {pedido.id}? O serviço de entregas será avisado do cancelamento pelo
              entregador.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Voltar</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={() =>
                controle.mutate('cancelamento', { onSettled: () => setCancelando(false) })
              }
              disabled={controle.isPending}
            >
              Cancelar o pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
