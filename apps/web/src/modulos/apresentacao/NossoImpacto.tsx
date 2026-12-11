import { useImpactoDaPlataforma } from '@/modulos/impacto'

import { Secao, Titulo } from './Secao'

// Só com o total liberado pela agregação mínima (ADR-028): em formação, carregando ou com falha, a
// seção não aparece (SPEC-029, CA-17; SPEC-030, CA-10)
export function NossoImpacto() {
  const impacto = useImpactoDaPlataforma()
  if (!impacto.isSuccess || impacto.data.total.emFormacao) return null
  const { doacoes, instituicoes, doadores } = impacto.data.total
  return (
    <Secao>
      {(titulo) => (
        <>
          <Titulo id={titulo}>O que já passou pelo Elos</Titulo>
          <ul className="mt-8 flex flex-col justify-between gap-6 sm:flex-row">
            <Numero valor={doacoes} rotulo="doações concluídas" />
            <Numero valor={instituicoes} rotulo="instituições atendidas" />
            <Numero valor={doadores} rotulo="doadores ativos" />
          </ul>
        </>
      )}
    </Secao>
  )
}

function Numero({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <li>
      <span className="text-primary block text-6xl leading-none font-extrabold tracking-tight lg:text-8xl">
        {valor}
      </span>{' '}
      <span>{rotulo}</span>
    </li>
  )
}
