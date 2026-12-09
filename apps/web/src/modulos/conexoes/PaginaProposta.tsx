import { zodResolver } from '@hookform/resolvers/zod'
import { aceiteDaProposta, type PropostaDaInstituicao } from '@elos/contratos'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import type { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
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
import { Form } from '@/components/ui/form'
import { Conversa } from '@/modulos/mensagens'

import { useAceitarProposta, useProposta, useRecusarProposta } from './consultas'
import { AVISO_DA_RECUSA, AVISO_DO_ACEITE, ROTULOS_DAS_SITUACOES } from './formato'
import type { EstadoDaLista } from './PaginaPropostas'

// Telas 2.3 e 5.3: a proposta, a pontuação explicada e a resposta (SPEC-011, CA-4 a CA-15)
export function PaginaProposta() {
  const { id = '' } = useParams()
  const proposta = useProposta(id)

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl leading-none font-semibold">Proposta de doação</h1>
        <Link to="/instituicao/propostas" className="text-sm underline underline-offset-4">
          Voltar às propostas
        </Link>
      </CardHeader>
      <CardContent className="space-y-6">
        {proposta.isPending && <Carregando />}
        {proposta.isError && <Recusa>{mensagemDoErro(proposta.error)}</Recusa>}
        {proposta.isSuccess && <Detalhe proposta={proposta.data} />}
      </CardContent>
    </Card>
  )
}

function dataDoDia(dia: string): string {
  const [ano, mes, data] = dia.split('-')
  return `${data}/${mes}/${ano}`
}

function Detalhe({ proposta }: { proposta: PropostaDaInstituicao }) {
  const { necessidade } = proposta
  return (
    <>
      <section className="space-y-1">
        <p className="text-lg font-medium break-words">{proposta.produto}</p>
        <ul className="text-muted-foreground space-y-1 text-sm">
          <li>{ROTULOS_DAS_CATEGORIAS[proposta.categoria]}</li>
          <li>{proposta.itens === 1 ? '1 item' : `${proposta.itens} itens`}</li>
          <li>Validade {dataDoDia(proposta.validade)}</li>
          <li>{proposta.distancia}</li>
          <li>
            {necessidade.descricao} · faltam {necessidade.falta} {necessidade.unidade}
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Pontuação {proposta.pontuacao} de 100</h2>
        <ul className="space-y-1 text-sm">
          {proposta.componentes.map((componente) => (
            <li key={componente.nome} className="break-words">
              {componente.nome} · {componente.nota} · {componente.frase}
            </li>
          ))}
        </ul>
      </section>

      {proposta.situacao === 'pendente' ? (
        <Resposta proposta={proposta} />
      ) : (
        <p className="font-medium">{ROTULOS_DAS_SITUACOES[proposta.situacao]}</p>
      )}
      <Retirada proposta={proposta} />
      {/* Só entre o aceite e a retirada (SPEC-013, CA-12 e CA-13) */}
      {proposta.codigoDeRetirada && <Conversa lado={{ tipo: 'proposta', id: proposta.id }} />}
    </>
  )
}

// O endereço do doador só aparece entre o aceite e a retirada (ADR-018; SPEC-012, CA-1 e CA-10)
function Retirada({ proposta }: { proposta: PropostaDaInstituicao }) {
  if (!proposta.retiradaEm && !proposta.codigoDeRetirada) return null
  return (
    <section aria-labelledby="retirada" className="space-y-2">
      <h2 id="retirada" className="font-semibold">
        Retirada
      </h2>
      {proposta.retiradaEm ? (
        <p className="text-sm">Retirada concluída em {dataEHoraEmFortaleza(proposta.retiradaEm)}</p>
      ) : (
        <>
          <p className="text-sm break-words">Busque no endereço: {proposta.enderecoDeRetirada}</p>
          <p className="text-sm">Mostre este código ao doador na retirada:</p>
          <p className="font-mono text-3xl font-bold tracking-widest">
            {proposta.codigoDeRetirada}
          </p>
          <p className="text-muted-foreground text-sm">
            Não é preciso se identificar: o código basta.
          </p>
        </>
      )}
    </section>
  )
}

function Resposta({ proposta }: { proposta: PropostaDaInstituicao }) {
  const navegar = useNavigate()
  const aceitar = useAceitarProposta()
  const recusar = useRecusarProposta()
  const [aceitando, setAceitando] = useState(false)
  const [recusando, setRecusando] = useState(false)
  const schema = aceiteDaProposta(proposta.necessidade.falta)
  const formulario = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { atendido: '' },
  })

  function voltarComAviso(aviso: string) {
    const estado: EstadoDaLista = { aviso }
    void navegar('/instituicao/propostas', { state: estado })
  }

  function confirmarAceite({ atendido }: z.output<typeof schema>) {
    aceitar.mutate(
      { id: proposta.id, atendido },
      { onSuccess: () => voltarComAviso(AVISO_DO_ACEITE) },
    )
  }

  function confirmarRecusa() {
    recusar.mutate(proposta.id, {
      onSuccess: () => voltarComAviso(AVISO_DA_RECUSA),
      onSettled: () => setRecusando(false),
    })
  }

  return (
    <section className="space-y-4">
      <p className="text-sm">Responda até {dataEHoraEmFortaleza(proposta.prazo)}</p>
      {aceitar.isError && <Recusa>{mensagemDoErro(aceitar.error)}</Recusa>}
      {recusar.isError && <Recusa>{mensagemDoErro(recusar.error)}</Recusa>}

      {aceitando ? (
        <Form {...formulario}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(evento) => void formulario.handleSubmit(confirmarAceite)(evento)}
          >
            <CampoDeTexto
              control={formulario.control}
              nome="atendido"
              rotulo={`Quanto desta doação atende a necessidade? (${proposta.necessidade.unidade})`}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={aceitar.isPending}>
                Confirmar aceite
              </Button>
              <Button type="button" variant="outline" onClick={() => setAceitando(false)}>
                Voltar
              </Button>
            </div>
          </form>
        </Form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAceitando(true)}>Aceitar</Button>
          <Button variant="outline" onClick={() => setRecusando(true)}>
            Recusar
          </Button>
        </div>
      )}

      <Dialog
        open={recusando}
        onOpenChange={(aberto) => {
          if (!aberto && !recusar.isPending) setRecusando(false)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recusar a proposta?</DialogTitle>
            <DialogDescription>A doação vai para outra instituição.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={recusar.isPending}
              onClick={() => setRecusando(false)}
            >
              Voltar
            </Button>
            <Button variant="destructive" disabled={recusar.isPending} onClick={confirmarRecusa}>
              Recusar proposta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
