import type { OfertaDoDoador } from '@elos/contratos'
import { PackageOpen, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { useGuardadoSemConexao } from '@/compartilhado/guardados'
import { IconeDaCategoria } from '@/compartilhado/paginas/Icones'
import { Aviso, Carregando, Recusa, Vazio } from '@/compartilhado/paginas/Moldura'
import { AvisoSemConexao, SemDadosGuardados } from '@/compartilhado/paginas/SemConexao'
import { Situacao } from '@/compartilhado/paginas/Situacao'
import { Button } from '@/components/ui/button'
import {
  CabecalhoDaPagina,
  ConteudoDaPagina,
  DescricaoDaPagina,
  Destaque,
  Pagina,
  Secao,
} from '@/compartilhado/paginas/Pagina'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ImpactoDoElos, NossoImpacto } from '@/modulos/impacto'

import { useCancelarOferta, useOfertas } from './consultas'
import { DialogoDaRetirada } from './DialogoDaRetirada'
import {
  agruparOfertas,
  AVISO_DA_RETIRADA,
  DESTINO_ANONIMO,
  ROTULOS_DAS_SITUACOES,
  ROTULOS_DOS_MODOS,
  dataDaValidade,
  itensPorExtenso,
  temDestino,
  VISUAL_DAS_SITUACOES,
} from './formato'

// O aviso da oferta publicada chega no state da navegação
export type EstadoDoPainel = { aviso?: string } | null

// Telas 3.1 e 5.6: painel do doador com "Minhas ofertas" (SPEC-007 e SPEC-008) e os cartões de impacto
// (SPEC-014 e SPEC-015)
export function PainelDoDoador() {
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico: senão volta ao recarregar a página ou voltar e avançar
  const [estado] = useState(() => location.state as EstadoDoPainel)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])
  const ofertas = useOfertas()
  // Sem conexão, a última lista guardada, com a hora (SPEC-018, CA-4)
  const semConexao = useGuardadoSemConexao('ofertas', ofertas)
  const lista = semConexao ? semConexao.dados : ofertas.data
  const cancelar = useCancelarOferta()
  const [cancelando, setCancelando] = useState<OfertaDoDoador>()
  const [cancelada, setCancelada] = useState(false)
  const [retirando, setRetirando] = useState<OfertaDoDoador>()
  const [retirada, setRetirada] = useState(false)

  // O diálogo fica aberto até a resposta: com o botão desabilitado, não sai um segundo pedido
  function confirmarCancelamento(oferta: OfertaDoDoador) {
    setCancelada(false)
    cancelar.mutate(oferta.id, {
      onSuccess: () => setCancelada(true),
      onSettled: () => setCancelando(undefined),
    })
  }

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Painel do doador</h1>
          <DescricaoDaPagina>
            Publique o que tem para doar; a plataforma conecta cada oferta a uma instituição, sem
            revelar quem é.
          </DescricaoDaPagina>
        </div>
        <Button asChild>
          <Link to="/doador/ofertas/nova">
            <Plus aria-hidden />
            Nova oferta
          </Link>
        </Button>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {estado?.aviso && <Aviso tom="sucesso">{estado.aviso}</Aviso>}
        {cancelada && <Aviso tom="sucesso">Oferta cancelada.</Aviso>}
        {retirada && <Aviso tom="sucesso">{AVISO_DA_RETIRADA}</Aviso>}
        {cancelar.isError && <Recusa>{mensagemDoErro(cancelar.error)}</Recusa>}
        <Secao aria-labelledby="minhas-ofertas">
          <h2 id="minhas-ofertas" className="text-lg font-semibold">
            Minhas ofertas
          </h2>
          {semConexao?.em && <AvisoSemConexao em={semConexao.em} />}
          {semConexao && !semConexao.em && <SemDadosGuardados />}
          {!semConexao && ofertas.isPending && <Carregando />}
          {!semConexao && ofertas.isError && (
            <Recusa aoTentar={() => void ofertas.refetch()}>{mensagemDoErro(ofertas.error)}</Recusa>
          )}
          {lista?.length === 0 && (
            <Vazio icone={PackageOpen} titulo="Você ainda não publicou ofertas.">
              Publique o que tem para doar, e a plataforma procura a instituição que mais precisa.
            </Vazio>
          )}
          {lista && lista.length > 0 && (
            <Ofertas
              ofertas={lista}
              aoCancelar={setCancelando}
              aoRetirar={(escolhida) => {
                setRetirada(false)
                setRetirando(escolhida)
              }}
            />
          )}
        </Secao>
        <Secao>
          <NossoImpacto />
        </Secao>
        <Secao>
          <ImpactoDoElos />
        </Secao>
      </ConteudoDaPagina>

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

      {retirando && (
        <DialogoDaRetirada
          oferta={retirando}
          aoFechar={() => setRetirando(undefined)}
          aoConfirmar={() => {
            setRetirando(undefined)
            setRetirada(true)
          }}
        />
      )}
    </Pagina>
  )
}

type Acoes = {
  aoCancelar: (oferta: OfertaDoDoador) => void
  aoRetirar: (oferta: OfertaDoDoador) => void
}

// Primeiro o que espera o doador; as encerradas ficam por último
function Ofertas({ ofertas, ...acoes }: { ofertas: OfertaDoDoador[] } & Acoes) {
  const { aRetirar, ativas, encerradas } = agruparOfertas(ofertas)
  return (
    <>
      {aRetirar.length > 0 && (
        <ul className="space-y-3">
          {aRetirar.map((oferta) => (
            <OfertaARetirar key={oferta.id} oferta={oferta} aoRetirar={acoes.aoRetirar} />
          ))}
        </ul>
      )}
      {ativas.length > 0 && (
        <ul className="divide-y">
          {ativas.map((oferta) => (
            <LinhaDaOferta key={oferta.id} oferta={oferta} aoCancelar={acoes.aoCancelar} />
          ))}
        </ul>
      )}
      {encerradas.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-muted-foreground text-sm font-semibold">Encerradas</h3>
          <ul className="divide-y">
            {encerradas.map((oferta) => (
              <LinhaDaOferta key={oferta.id} oferta={oferta} aoCancelar={acoes.aoCancelar} />
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function SituacaoDaLinha({ oferta }: { oferta: OfertaDoDoador }) {
  return (
    <Situacao {...VISUAL_DAS_SITUACOES[oferta.situacao]}>
      {ROTULOS_DAS_SITUACOES[oferta.situacao]}
    </Situacao>
  )
}

function Dados({ oferta }: { oferta: OfertaDoDoador }) {
  return (
    <>
      <span>{ROTULOS_DAS_CATEGORIAS[oferta.categoria]}</span>
      <span>Validade {dataDaValidade(oferta.validade)}</span>
      <span>{itensPorExtenso(oferta.itens)}</span>
      <span>{ROTULOS_DOS_MODOS[oferta.modo]}</span>
    </>
  )
}

function OfertaARetirar({
  oferta,
  aoRetirar,
}: { oferta: OfertaDoDoador } & Pick<Acoes, 'aoRetirar'>) {
  return (
    <li>
      <Destaque>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <span className="min-w-0 text-lg leading-snug font-semibold break-words">
            {oferta.produto}
          </span>
          <SituacaoDaLinha oferta={oferta} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
          <Dados oferta={oferta} />
        </div>
        <p className="text-sm break-words opacity-90">{DESTINO_ANONIMO}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="destaque" onClick={() => aoRetirar(oferta)}>
            Confirmar retirada
          </Button>
          <Button variant="destaque-contorno" asChild>
            <Link to={`/doador/ofertas/${oferta.id}/retirada`}>Combinar a retirada</Link>
          </Button>
        </div>
      </Destaque>
    </li>
  )
}

function LinhaDaOferta({
  oferta,
  aoCancelar,
}: { oferta: OfertaDoDoador } & Pick<Acoes, 'aoCancelar'>) {
  return (
    <li className="flex gap-3 py-4">
      <IconeDaCategoria categoria={oferta.categoria} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 font-medium break-words">{oferta.produto}</span>
          <SituacaoDaLinha oferta={oferta} />
        </div>
        <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Dados oferta={oferta} />
        </div>
        {temDestino(oferta.situacao) && (
          <p className="text-muted-foreground text-sm break-words">{DESTINO_ANONIMO}</p>
        )}
        {oferta.situacao === 'disponivel' && (
          <div>
            <Button variant="outline" size="sm" onClick={() => aoCancelar(oferta)}>
              Cancelar oferta
            </Button>
          </div>
        )}
        {oferta.situacao === 'conectada' && oferta.codigoDaEntrega && (
          // Na entrega não há código de retirada nem conversa: o doador entrega ao entregador (SPEC-019)
          <p className="text-sm">
            Entrega {oferta.codigoDaEntrega}: entregue ao entregador com este código.
          </p>
        )}
      </div>
    </li>
  )
}
