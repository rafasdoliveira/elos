import type { PeriodoDoDoador } from '@elos/contratos'

import { useImpactoDoDoador } from './consultas'
import { contagem, linhaDaCategoria } from './formato'

// Cartão do painel do doador, só com os números dele (SPEC-015)
export function NossoImpacto() {
  const impacto = useImpactoDoDoador()
  if (!impacto.isSuccess) return null
  const { mes, total } = impacto.data
  return (
    <section aria-labelledby="nosso-impacto" className="space-y-3">
      <h2 id="nosso-impacto" className="text-lg font-semibold">
        Nosso impacto
      </h2>
      {total.doacoes === 0 ? (
        <p className="text-muted-foreground text-sm">
          Seus números aparecem depois da primeira doação concluída.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Periodo titulo="Este mês" periodo={mes} vazio="Nenhuma doação concluída este mês." />
          <Periodo titulo="Desde o início" periodo={total} />
        </div>
      )}
    </section>
  )
}

function Periodo({
  titulo,
  periodo,
  vazio,
}: {
  titulo: string
  periodo: PeriodoDoDoador
  vazio?: string
}) {
  return (
    <div className="space-y-1 text-sm">
      <h3 className="font-medium">{titulo}</h3>
      {periodo.doacoes === 0 ? (
        <p className="text-muted-foreground">{vazio}</p>
      ) : (
        <ul className="space-y-1">
          <li>{contagem(periodo.doacoes, 'doação concluída', 'doações concluídas')}</li>
          {periodo.categorias.map(({ categoria, kg }) => (
            <li key={categoria}>{linhaDaCategoria(categoria, kg)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
