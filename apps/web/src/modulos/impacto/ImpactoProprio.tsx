import type { PeriodoProprio } from '@elos/contratos'

import { contagem, linhaDaCategoria } from './formato'

export interface TextosDoImpacto {
  titulo: string
  singular: string
  plural: string
  semNenhuma: string
  semNoMes: string
}

// Cartão dos números da própria organização: o do doador (SPEC-015) e o da instituição (SPEC-016)
export function ImpactoProprio({
  id,
  textos,
  mes,
  total,
}: {
  id: string
  textos: TextosDoImpacto
  mes: PeriodoProprio
  total: PeriodoProprio
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-semibold">
        {textos.titulo}
      </h2>
      {total.doacoes === 0 ? (
        <p className="text-muted-foreground text-sm">{textos.semNenhuma}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Periodo titulo="Este mês" periodo={mes} textos={textos} />
          <Periodo titulo="Desde o início" periodo={total} textos={textos} />
        </div>
      )}
    </section>
  )
}

function Periodo({
  titulo,
  periodo,
  textos,
}: {
  titulo: string
  periodo: PeriodoProprio
  textos: TextosDoImpacto
}) {
  return (
    <div className="space-y-1 text-sm">
      <h3 className="font-medium">{titulo}</h3>
      {periodo.doacoes === 0 ? (
        <p className="text-muted-foreground">{textos.semNoMes}</p>
      ) : (
        <ul className="space-y-1">
          <li>{contagem(periodo.doacoes, textos.singular, textos.plural)}</li>
          {periodo.categorias.map(({ categoria, kg }) => (
            <li key={categoria}>{linhaDaCategoria(categoria, kg)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
