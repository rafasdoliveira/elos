import { useImpactoDaPlataforma } from '@/modulos/impacto'

import { Secao } from './Secao'

// Só com o total liberado pela agregação mínima (ADR-028): em formação, carregando ou com falha, a
// seção não aparece (SPEC-029, CA-16 e CA-17)
export function NossoImpacto() {
  const impacto = useImpactoDaPlataforma()
  if (!impacto.isSuccess || impacto.data.total.emFormacao) return null
  const { doacoes, instituicoes, doadores } = impacto.data.total
  return (
    <Secao titulo="Nosso impacto" faixa="border-t">
      <ul className="grid gap-8 sm:grid-cols-3">
        <Numero valor={doacoes} rotulo="doações concluídas" />
        <Numero valor={instituicoes} rotulo="instituições atendidas" />
        <Numero valor={doadores} rotulo="doadores ativos" />
      </ul>
    </Secao>
  )
}

function Numero({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <li>
      <span className="text-primary block text-5xl font-semibold tracking-tight tabular-nums">
        {valor}
      </span>{' '}
      <span className="text-muted-foreground">{rotulo}</span>
    </li>
  )
}
