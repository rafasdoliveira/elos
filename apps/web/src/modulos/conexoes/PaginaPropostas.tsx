import type { PropostaNaLista } from '@elos/contratos'
import { Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { useGuardadoSemConexao } from '@/compartilhado/guardados'
import { IconeDaCategoria } from '@/compartilhado/paginas/Icones'
import { Aviso, Carregando, Recusa, Vazio } from '@/compartilhado/paginas/Moldura'
import { AvisoSemConexao, SemDadosGuardados } from '@/compartilhado/paginas/SemConexao'
import { Situacao } from '@/compartilhado/paginas/Situacao'

import { usePropostas } from './consultas'
import { pendentesPorPrazo, rotuloDaResposta, visualDaResposta } from './formato'
import { Pendencias } from './Pendencias'

// O aviso do aceite e da recusa chega no state da navegação
export type EstadoDaLista = { aviso?: string } | null

// Tela 2.7, "Propostas" (SPEC-011, CA-1 e CA-2)
export function PaginaPropostas() {
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico, como na lista de necessidades
  const [estado] = useState(() => location.state as EstadoDaLista)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Propostas</h1>
        <LinkDeTexto to="/instituicao" className="text-sm">
          Voltar ao painel
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {estado?.aviso && <Aviso tom="sucesso">{estado.aviso}</Aviso>}
        <Lista />
      </ConteudoDaPagina>
    </Pagina>
  )
}

function Lista() {
  const propostas = usePropostas()
  // Sem conexão, a última lista guardada, com a hora (SPEC-018, CA-3)
  const semConexao = useGuardadoSemConexao('propostas', propostas)
  if (semConexao && !semConexao.em) return <SemDadosGuardados />
  if (semConexao?.em) {
    return (
      <>
        <AvisoSemConexao em={semConexao.em} />
        <Itens propostas={semConexao.dados} />
      </>
    )
  }
  if (propostas.isPending) return <Carregando />
  if (propostas.isError) {
    return (
      <Recusa aoTentar={() => void propostas.refetch()}>{mensagemDoErro(propostas.error)}</Recusa>
    )
  }
  return <Itens propostas={propostas.data} />
}

function Itens({ propostas }: { propostas: PropostaNaLista[] }) {
  if (propostas.length === 0) {
    return (
      <Vazio icone={Inbox}>
        Nenhuma proposta por enquanto. Avisamos por e-mail quando chegar uma.
      </Vazio>
    )
  }
  const pendentes = pendentesPorPrazo(propostas)
  const respondidas = propostas.filter((proposta) => !pendentes.includes(proposta))
  return (
    <>
      {pendentes.length > 0 && (
        <section aria-labelledby="precisa-de-voce" className="space-y-3">
          <h2 id="precisa-de-voce" className="text-lg font-semibold">
            Precisa de você
          </h2>
          <Pendencias propostas={pendentes} />
        </section>
      )}
      {respondidas.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Respondidas</h2>
          <ul className="divide-y">
            {respondidas.map((proposta) => (
              <Item key={proposta.id} proposta={proposta} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function Item({ proposta }: { proposta: PropostaNaLista }) {
  return (
    <li className="flex gap-3 py-4">
      <IconeDaCategoria categoria={proposta.categoria} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 font-medium break-words">{proposta.produto}</span>
          <Situacao {...visualDaResposta(proposta)}>
            {proposta.retiradaEm ? 'Retirada concluída' : rotuloDaResposta(proposta)}
          </Situacao>
        </div>
        <span className="text-muted-foreground text-sm">
          {ROTULOS_DAS_CATEGORIAS[proposta.categoria]}
        </span>
        <Link
          to={`/instituicao/propostas/${proposta.id}`}
          className="w-fit py-1 text-sm underline underline-offset-4"
        >
          Ver proposta
        </Link>
      </div>
    </li>
  )
}
