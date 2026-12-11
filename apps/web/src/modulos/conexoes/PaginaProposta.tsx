import { zodResolver } from '@hookform/resolvers/zod'
import { aceiteDaProposta, type PropostaDaInstituicao } from '@elos/contratos'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Clock } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router'
import type { z } from 'zod'

import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { ErroDaApi, mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { dataEHoraEmFortaleza, tempoQueFalta } from '@/compartilhado/horario'
import { IconeDaCategoria } from '@/compartilhado/paginas/Icones'
import { Situacao } from '@/compartilhado/paginas/Situacao'
import {
  apagarGuardado,
  guardar,
  lerGuardado,
  ehFalhaDeRede,
  useConectado,
  type ChaveGuardada,
} from '@/compartilhado/guardados'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import {
  AvisoSemConexao,
  PrecisaDeConexao,
  SemDadosGuardados,
} from '@/compartilhado/paginas/SemConexao'
import { Button } from '@/components/ui/button'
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

import { ComoChega } from './ComoChega'
import { useAceitarProposta, useProposta, useRecusarProposta } from './consultas'
import { AVISO_DA_RECUSA, AVISO_DO_ACEITE, fraseDaResposta } from './formato'
import type { EstadoDaLista } from './PaginaPropostas'

// Telas 2.3 e 5.3: a proposta, a pontuação explicada e a resposta (SPEC-011, CA-4 a CA-15)
export function PaginaProposta() {
  const { id = '' } = useParams()
  const proposta = useProposta(id)
  const conectado = useConectado()
  const { state } = useLocation() as { state: EstadoDaLista | null }
  useGuardarRetirada(id, proposta)

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Proposta de doação</h1>
        <LinkDeTexto to="/instituicao/propostas" className="text-sm">
          Voltar às propostas
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-6">
        {(!conectado && !proposta.isSuccess) || ehFalhaDeRede(proposta.error) ? (
          <RetiradaGuardada id={id} />
        ) : (
          <>
            {state?.aviso && <Aviso tom="sucesso">{state.aviso}</Aviso>}
            {proposta.isPending && <Carregando />}
            {proposta.isError && <Recusa>{mensagemDoErro(proposta.error)}</Recusa>}
            {proposta.isSuccess && <Detalhe proposta={proposta.data} />}
          </>
        )}
      </ConteudoDaPagina>
    </Pagina>
  )
}

// Só o código e o endereço da retirada em andamento ficam no aparelho (ADR-029, SPEC-018 CA-5).
// Apagados quando a retirada termina ou a proposta deixa de ser da instituição (CA-8)
type RetiradaNoAparelho = { codigo: string; endereco?: string }

function chaveDaRetirada(id: string): ChaveGuardada {
  return `retirada:${id}`
}

function useGuardarRetirada(id: string, proposta: ReturnType<typeof useProposta>) {
  const { isSuccess, data, error, dataUpdatedAt } = proposta
  useEffect(() => {
    if (isSuccess) {
      if (data.codigoDeRetirada && !data.retiradaEm) {
        const retirada: RetiradaNoAparelho = {
          codigo: data.codigoDeRetirada,
          endereco: data.enderecoDeRetirada,
        }
        guardar(chaveDaRetirada(id), retirada, new Date(dataUpdatedAt))
      } else {
        apagarGuardado(chaveDaRetirada(id))
      }
    } else if (error instanceof ErroDaApi && error.status === 404) {
      apagarGuardado(chaveDaRetirada(id))
    }
  }, [id, isSuccess, data, error, dataUpdatedAt])
}

function RetiradaGuardada({ id }: { id: string }) {
  const guardada = lerGuardado<RetiradaNoAparelho>(chaveDaRetirada(id))
  if (!guardada) return <SemDadosGuardados />
  return (
    <>
      <AvisoSemConexao em={guardada.em} />
      <section aria-labelledby="retirada" className="space-y-2">
        <h2 id="retirada" className="font-semibold">
          Retirada
        </h2>
        <CodigoDaRetirada codigo={guardada.dados.codigo} endereco={guardada.dados.endereco} />
      </section>
    </>
  )
}

function CodigoDaRetirada({ codigo, endereco }: { codigo: string; endereco?: string }) {
  return (
    <>
      <p className="text-sm break-words">Busque no endereço: {endereco}</p>
      <p className="text-sm">Mostre este código ao doador na retirada:</p>
      <p className="font-mono text-3xl font-bold tracking-widest">{codigo}</p>
      <p className="text-muted-foreground text-sm">Não é preciso se identificar: o código basta.</p>
    </>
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
      <section className="flex gap-3">
        <IconeDaCategoria categoria={proposta.categoria} />
        <div className="min-w-0 space-y-1">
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
        </div>
      </section>

      {proposta.situacao === 'pendente' ? (
        <Resposta proposta={proposta} />
      ) : (
        <p className="font-medium">{fraseDaResposta(proposta)}</p>
      )}
      <ComoChega proposta={proposta} />
      <Retirada proposta={proposta} />
      {/* Só entre o aceite e a retirada (SPEC-013, CA-12 e CA-13) */}
      {proposta.codigoDeRetirada && <Conversa lado={{ tipo: 'proposta', id: proposta.id }} />}

      <section className="space-y-2">
        <h2 className="font-semibold">Pontuação {proposta.pontuacao} de 100</h2>
        <ul className="space-y-3 text-sm">
          {proposta.componentes.map((componente) => (
            <li key={componente.nome} className="break-words">
              {componente.nome} · {componente.nota} · {componente.frase}
              <span aria-hidden className="bg-muted mt-1 block h-2 max-w-md rounded-full">
                <span
                  className="bg-primary block h-full rounded-full"
                  style={{ width: `${Math.min(componente.nota, 100)}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      </section>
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
        proposta.codigoDeRetirada && (
          <CodigoDaRetirada
            codigo={proposta.codigoDeRetirada}
            endereco={proposta.enderecoDeRetirada}
          />
        )
      )}
    </section>
  )
}

function Resposta({ proposta }: { proposta: PropostaDaInstituicao }) {
  const navegar = useNavigate()
  const aceitar = useAceitarProposta()
  const recusar = useRecusarProposta()
  const conectado = useConectado()
  const resta = tempoQueFalta(proposta.prazo)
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

  // Fica na proposta: a instituição escolhe em seguida como a doação chega (SPEC-019, CA-1)
  function confirmarAceite({ atendido }: z.output<typeof schema>) {
    aceitar.mutate(
      { id: proposta.id, atendido },
      {
        onSuccess: () => {
          const estado: EstadoDaLista = { aviso: AVISO_DO_ACEITE }
          void navegar('.', { replace: true, state: estado })
        },
      },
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
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">Responda até {dataEHoraEmFortaleza(proposta.prazo)}</p>
        {resta && (
          <Situacao tom="alerta" icone={Clock}>
            {resta}
          </Situacao>
        )}
      </div>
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
              <Button type="submit" disabled={aceitar.isPending || !conectado}>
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
          <Button disabled={!conectado} onClick={() => setAceitando(true)}>
            Aceitar
          </Button>
          <Button variant="outline" disabled={!conectado} onClick={() => setRecusando(true)}>
            Recusar
          </Button>
        </div>
      )}
      <PrecisaDeConexao />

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
            <Button
              variant="destructive"
              disabled={recusar.isPending || !conectado}
              onClick={confirmarRecusa}
            >
              Recusar proposta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
