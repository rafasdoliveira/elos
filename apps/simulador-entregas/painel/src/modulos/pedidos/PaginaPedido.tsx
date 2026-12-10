import {
  MENSAGEM_DO_PONTO_APAGADO,
  ROTULOS_DAS_SITUACOES_DO_PEDIDO,
  type DetalheDoPedidoDoOperador,
} from '@elos/contratos'
import { Link, useParams } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { emDataHora, emReais, ROTULOS_DOS_VEICULOS } from '@/compartilhado/formato'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import { Avisos } from './Avisos'
import { usePedido } from './consultas'
import { Controles } from './Controles'

type Ponto = DetalheDoPedidoDoOperador['coleta']

// "Coleta" e "Entrega", sem nome das partes (ADR-022)
function CartaoDoPonto({ titulo, ponto }: { titulo: string; ponto: Ponto }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{titulo}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        {ponto ? (
          <>
            <p>{ponto.endereco}</p>
            <p>CEP {ponto.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2')}</p>
            <p>{ponto.contato}</p>
          </>
        ) : (
          <p className="text-muted-foreground">{MENSAGEM_DO_PONTO_APAGADO}</p>
        )}
      </CardContent>
    </Card>
  )
}

// Tela 6.2: o pedido, os controles da simulação e os avisos ao serviço de entregas (SPEC-024)
export function PaginaPedido() {
  const { id = '' } = useParams()
  const consulta = usePedido(id)

  if (consulta.isPending) return <p className="text-muted-foreground">Carregando o pedido…</p>
  if (consulta.isError) {
    return (
      <div className="space-y-3">
        <Alert variant="destructive">
          <AlertDescription>{mensagemDoErro(consulta.error)}</AlertDescription>
        </Alert>
        <Link to="/" className="text-sm underline underline-offset-4">
          Voltar aos pedidos
        </Link>
      </div>
    )
  }

  const pedido = consulta.data
  return (
    <>
      <div className="space-y-1">
        <Link to="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Voltar aos pedidos
        </Link>
        <h1 className="font-mono text-2xl font-semibold">{pedido.id}</h1>
        <p>
          Situação: <strong>{ROTULOS_DAS_SITUACOES_DO_PEDIDO[pedido.situacao]}</strong>
        </p>
      </div>
      <section aria-label="Controles da simulação" className="space-y-2">
        <h2 className="text-lg font-semibold">Controles da simulação</h2>
        <Controles pedido={pedido} />
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <CartaoDoPonto titulo="Coleta" ponto={pedido.coleta} />
        <CartaoDoPonto titulo="Entrega" ponto={pedido.entrega} />
      </div>
      <section aria-label="Entrega" className="grid gap-2 text-sm md:grid-cols-4">
        <p>Veículo: {ROTULOS_DOS_VEICULOS[pedido.veiculo]}</p>
        <p>Distância: {pedido.distanciaEmKm.toLocaleString('pt-BR')} km</p>
        <p>Valor: {emReais(pedido.valorEmCentavos)}</p>
        <p>
          Itens: {pedido.itens.volumes} volumes, {pedido.itens.pesoEmKg.toLocaleString('pt-BR')} kg,{' '}
          {pedido.itens.volumeEmM3.toLocaleString('pt-BR')} m³
        </p>
      </section>
      <section aria-label="Histórico" className="space-y-2">
        <h2 className="text-lg font-semibold">Histórico</h2>
        <ol className="space-y-1 text-sm">
          {pedido.historico.map((mudanca) => (
            <li key={`${mudanca.situacao}-${mudanca.em}`}>
              {ROTULOS_DAS_SITUACOES_DO_PEDIDO[mudanca.situacao]} · {emDataHora(mudanca.em)}
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Avisos ao serviço de entregas" className="space-y-2">
        <h2 className="text-lg font-semibold">Avisos ao serviço de entregas</h2>
        <Avisos pedido={pedido} />
      </section>
    </>
  )
}
