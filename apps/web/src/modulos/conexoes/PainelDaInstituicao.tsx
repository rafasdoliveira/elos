import { Inbox, List, Plus } from 'lucide-react'
import { Link } from 'react-router'

import { Alerta } from '@/compartilhado/paginas/Moldura'
import {
  CabecalhoDaPagina,
  DescricaoDaPagina,
  Pagina,
  Secao,
  TituloDaPagina,
} from '@/compartilhado/paginas/Pagina'
import { Button } from '@/components/ui/button'
import { ImpactoDoElos, OQueRecebemos } from '@/modulos/impacto'

import { usePropostasPendentes } from './consultas'

// Painel da instituição (2.1): necessidades e propostas, com o número das pendentes (CA-3)
export function PainelDaInstituicao() {
  const pendentes = usePropostasPendentes()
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
        <Alerta tom="atencao" titulo="Há propostas de doação aguardando resposta">
          Responda dentro do prazo; depois dele, a doação passa para a próxima instituição.
        </Alerta>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Atalho
          icone={<List aria-hidden className="text-muted-foreground size-4" />}
          descricao="Registre o que a instituição precisa e acompanhe o atendimento."
        >
          <Link to="/instituicao/necessidades" className="hover:underline">
            Necessidades
          </Link>
        </Atalho>
        <Atalho
          icone={<Inbox aria-hidden className="text-muted-foreground size-4" />}
          descricao="Doações que a plataforma conectou às suas necessidades."
        >
          <Link to="/instituicao/propostas" className="hover:underline">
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
  icone: React.ReactNode
  descricao: string
  children: React.ReactNode
}) {
  return (
    <Secao className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{children}</h2>
        {icone}
      </div>
      <p className="text-muted-foreground text-sm">{descricao}</p>
    </Secao>
  )
}
