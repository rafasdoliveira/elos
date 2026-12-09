import type { OfertaDoDoador } from '@elos/contratos'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { BotaoSair } from '@/modulos/auth'

import { useCancelarOferta, useOfertas } from './consultas'
import {
  ROTULOS_DAS_SITUACOES,
  ROTULOS_DOS_MODOS,
  dataDaValidade,
  itensPorExtenso,
} from './formato'

// O aviso da oferta publicada chega no state da navegação
export type EstadoDoPainel = { aviso?: string } | null

// Telas 3.1 e 5.6: painel do doador com "Minhas ofertas" (SPEC-007 e SPEC-008).
// PENDENTE: os cartões de impacto vêm da HU #64
export function PainelDoDoador() {
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico: senão volta ao recarregar a página ou voltar e avançar
  const [estado] = useState(() => location.state as EstadoDoPainel)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])
  const ofertas = useOfertas()
  const cancelar = useCancelarOferta()
  const [cancelando, setCancelando] = useState<OfertaDoDoador>()
  const [cancelada, setCancelada] = useState(false)

  // O diálogo fica aberto até a resposta: com o botão desabilitado, não sai um segundo pedido
  function confirmarCancelamento(oferta: OfertaDoDoador) {
    setCancelada(false)
    cancelar.mutate(oferta.id, {
      onSuccess: () => setCancelada(true),
      onSettled: () => setCancelando(undefined),
    })
  }

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl leading-none font-semibold">Painel do doador</h1>
        <div>
          <BotaoSair />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {estado?.aviso && <Aviso>{estado.aviso}</Aviso>}
        {cancelada && <Aviso>Oferta cancelada.</Aviso>}
        {cancelar.isError && <Recusa>{mensagemDoErro(cancelar.error)}</Recusa>}
        <Button asChild>
          <Link to="/doador/ofertas/nova">Nova oferta</Link>
        </Button>

        <section aria-labelledby="minhas-ofertas" className="space-y-2">
          <h2 id="minhas-ofertas" className="text-lg font-semibold">
            Minhas ofertas
          </h2>
          {ofertas.isPending && <Carregando />}
          {ofertas.isError && <Recusa>{mensagemDoErro(ofertas.error)}</Recusa>}
          {ofertas.isSuccess && ofertas.data.length === 0 && (
            <p className="text-muted-foreground text-sm">Você ainda não publicou ofertas.</p>
          )}
          {ofertas.isSuccess && ofertas.data.length > 0 && (
            <ul className="divide-y">
              {ofertas.data.map((oferta) => (
                <LinhaDaOferta key={oferta.id} oferta={oferta} aoCancelar={setCancelando} />
              ))}
            </ul>
          )}
        </section>
      </CardContent>

      <Dialog
        open={cancelando !== undefined}
        onOpenChange={(aberto) => {
          if (!aberto && !cancelar.isPending) setCancelando(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar oferta</DialogTitle>
            <DialogDescription>
              {cancelando &&
                `A oferta de ${cancelando.produto} deixa de ser oferecida às instituições.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={cancelar.isPending}
              onClick={() => setCancelando(undefined)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={cancelar.isPending}
              onClick={() => cancelando && confirmarCancelamento(cancelando)}
            >
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function LinhaDaOferta({
  oferta,
  aoCancelar,
}: {
  oferta: OfertaDoDoador
  aoCancelar: (oferta: OfertaDoDoador) => void
}) {
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium break-words">{oferta.produto}</span>
        <span className="text-sm font-medium">{ROTULOS_DAS_SITUACOES[oferta.situacao]}</span>
      </div>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span>{ROTULOS_DAS_CATEGORIAS[oferta.categoria]}</span>
        <span>Validade {dataDaValidade(oferta.validade)}</span>
        <span>{itensPorExtenso(oferta.itens)}</span>
        <span>{ROTULOS_DOS_MODOS[oferta.modo]}</span>
      </div>
      {oferta.situacao === 'disponivel' && (
        <div>
          <Button variant="outline" size="sm" onClick={() => aoCancelar(oferta)}>
            Cancelar oferta
          </Button>
        </div>
      )}
    </li>
  )
}
