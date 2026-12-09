import { Link } from 'react-router'

import { Moldura } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { BotaoSair } from '@/modulos/auth'
import { ImpactoDoElos, OQueRecebemos } from '@/modulos/impacto'

import { usePropostas } from './consultas'

// Painel da instituição (2.1): necessidades e propostas, com o número das pendentes (CA-3)
export function PainelDaInstituicao() {
  const propostas = usePropostas()
  const pendentes = propostas.data?.filter((p) => p.situacao === 'pendente').length ?? 0
  return (
    <Moldura titulo="Painel da instituição">
      <Button asChild className="w-full">
        <Link to="/instituicao/necessidades">Necessidades</Link>
      </Button>
      <Button asChild className="w-full">
        <Link to="/instituicao/propostas">
          Propostas{' '}
          {pendentes > 0 && (
            <span className="bg-background text-foreground rounded-full px-2 text-xs font-semibold">
              {pendentes}
            </span>
          )}
        </Link>
      </Button>
      <BotaoSair />
      <OQueRecebemos />
      <ImpactoDoElos />
    </Moldura>
  )
}
