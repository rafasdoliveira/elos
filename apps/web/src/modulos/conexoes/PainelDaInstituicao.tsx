import { Inbox, List, type LucideIcon, Plus } from 'lucide-react'
import { Link } from 'react-router'

import { IconeDaCategoria, IconeEmCaixa } from '@/compartilhado/paginas/Icones'
import {
  CabecalhoDaPagina,
  DescricaoDaPagina,
  Pagina,
  Secao,
  TituloDaPagina,
} from '@/compartilhado/paginas/Pagina'
import { Situacao } from '@/compartilhado/paginas/Situacao'
import { Button } from '@/components/ui/button'
import { ImpactoDoElos, OQueRecebemos } from '@/modulos/impacto'

import { usePropostas } from './consultas'
import { emAndamento, pendentesPorPrazo, rotuloDaResposta, visualDaResposta } from './formato'
import { Pendencias } from './Pendencias'

const MAXIMO_NO_PAINEL = 3

// Painel da instituição (2.1): necessidades e propostas, com o número das pendentes (CA-3)
export function PainelDaInstituicao() {
  const propostas = usePropostas().data ?? []
  const aResponder = pendentesPorPrazo(propostas)
  const pendentes = aResponder.length
  const aceitas = propostas.filter(emAndamento).slice(0, MAXIMO_NO_PAINEL)
  return (
    <Pagina>
      <CabecalhoDaPagina>
        <div>
          <TituloDaPagina>Painel da instituição</TituloDaPagina>
          <DescricaoDaPagina>
            Acompanhe suas necessidades e as doações que a plataforma conectou a você.
          </DescricaoDaPagina>
        </div>
        <Button asChild>
          <Link to="/instituicao/necessidades/nova">
            <Plus aria-hidden />
            Nova necessidade
          </Link>
        </Button>
      </CabecalhoDaPagina>

      {pendentes > 0 && (
        <section aria-labelledby="precisa-de-voce" className="space-y-3">
          <div>
            <h2 id="precisa-de-voce" className="text-lg font-semibold">
              Precisa de você
            </h2>
            <p className="text-muted-foreground text-sm">
              Depois do prazo, a doação passa para a próxima instituição.
            </p>
          </div>
          <Pendencias propostas={aResponder.slice(0, MAXIMO_NO_PAINEL)} />
          {pendentes > MAXIMO_NO_PAINEL && (
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link to="/instituicao/propostas">Ver todas as propostas</Link>
            </Button>
          )}
        </section>
      )}

      {aceitas.length > 0 && (
        <Secao aria-labelledby="em-andamento" className="space-y-1">
          <h2 id="em-andamento" className="text-lg font-semibold">
            Em andamento
          </h2>
          <ul className="divide-y">
            {aceitas.map((proposta) => (
              <li key={proposta.id}>
                <Link
                  to={`/instituicao/propostas/${proposta.id}`}
                  className="hover:bg-muted/50 flex items-center gap-3 rounded-md py-3"
                >
                  <IconeDaCategoria categoria={proposta.categoria} />
                  <span className="min-w-0 flex-1 font-medium break-words">{proposta.produto}</span>
                  <Situacao {...visualDaResposta(proposta)}>{rotuloDaResposta(proposta)}</Situacao>
                </Link>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Atalho
          icone={List}
          descricao="Registre o que a instituição precisa e acompanhe o atendimento."
        >
          <Link to="/instituicao/necessidades" className="after:absolute after:inset-0">
            Necessidades
          </Link>
        </Atalho>
        <Atalho icone={Inbox} descricao="Doações que a plataforma conectou às suas necessidades.">
          <Link to="/instituicao/propostas" className="after:absolute after:inset-0">
            Propostas{' '}
            {pendentes > 0 && (
              <span className="bg-primary text-primary-foreground rounded-full px-2 text-xs font-semibold">
                {pendentes}
              </span>
            )}
          </Link>
        </Atalho>
      </div>

      <Secao>
        <OQueRecebemos />
      </Secao>

      <Secao>
        <ImpactoDoElos />
      </Secao>
    </Pagina>
  )
}

function Atalho({
  icone,
  descricao,
  children,
}: {
  icone: LucideIcon
  descricao: string
  children: React.ReactNode
}) {
  return (
    <Secao className="hover:bg-muted/50 relative flex items-center gap-3 space-y-0">
      <IconeEmCaixa icone={icone} />
      <div>
        <h2 className="font-semibold">{children}</h2>
        <p className="text-muted-foreground text-sm">{descricao}</p>
      </div>
    </Secao>
  )
}
