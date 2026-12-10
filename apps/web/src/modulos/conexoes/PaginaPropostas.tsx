import type { PropostaNaLista } from '@elos/contratos'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { useGuardadoSemConexao } from '@/compartilhado/guardados'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { AvisoSemConexao, SemDadosGuardados } from '@/compartilhado/paginas/SemConexao'

import { usePropostas } from './consultas'
import { rotuloDaResposta } from './formato'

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
        <Link to="/instituicao" className="text-sm underline underline-offset-4">
          Voltar ao painel
        </Link>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {estado?.aviso && <Aviso>{estado.aviso}</Aviso>}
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
  if (propostas.isError) return <Recusa>{mensagemDoErro(propostas.error)}</Recusa>
  return <Itens propostas={propostas.data} />
}

function Itens({ propostas }: { propostas: PropostaNaLista[] }) {
  if (propostas.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nenhuma proposta por enquanto. Avisamos por e-mail quando chegar uma.
      </p>
    )
  }
  const pendentes = propostas.filter((p) => p.situacao === 'pendente')
  const respondidas = propostas.filter((p) => p.situacao !== 'pendente')
  return (
    <>
      {pendentes.length > 0 && (
        <ul className="divide-y">
          {pendentes.map((proposta) => (
            <Item key={proposta.id} proposta={proposta} />
          ))}
        </ul>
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
    <li className="flex flex-col gap-1 py-3">
      <span className="font-medium break-words">{proposta.produto}</span>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span>{ROTULOS_DAS_CATEGORIAS[proposta.categoria]}</span>
        {proposta.situacao === 'pendente' ? (
          <span>Responda até {dataEHoraEmFortaleza(proposta.prazo)}</span>
        ) : (
          <span>
            {proposta.aguardaValor
              ? 'Confirme o novo valor da entrega'
              : proposta.retiradaEm
                ? 'Retirada concluída'
                : rotuloDaResposta(proposta)}
          </span>
        )}
      </div>
      <Link
        to={`/instituicao/propostas/${proposta.id}`}
        className="text-sm underline underline-offset-4"
      >
        Ver proposta
      </Link>
    </li>
  )
}
