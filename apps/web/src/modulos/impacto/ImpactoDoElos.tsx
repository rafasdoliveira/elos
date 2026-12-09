import type { PeriodoDaPlataforma } from '@elos/contratos'

import { horaEmFortaleza } from '@/compartilhado/horario'

import { useImpactoDaPlataforma } from './consultas'
import { contagem, linhaDaCategoria } from './formato'

// Cartão da tela de entrar e dos três painéis (SPEC-014). Na falha ou carregando, não aparece (CA-5)
export function ImpactoDoElos() {
  const impacto = useImpactoDaPlataforma()
  if (!impacto.isSuccess) return null
  const { mes, total, atualizadoEm } = impacto.data
  return (
    <section aria-labelledby="impacto-do-elos" className="space-y-3 border-t pt-4">
      <h2 id="impacto-do-elos" className="font-semibold">
        Impacto do Elos
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Periodo titulo="Este mês" periodo={mes} />
        <Periodo titulo="Desde o início" periodo={total} />
      </div>
      <p className="text-muted-foreground text-xs">Atualizado às {horaEmFortaleza(atualizadoEm)}</p>
    </section>
  )
}

function Periodo({ titulo, periodo }: { titulo: string; periodo: PeriodoDaPlataforma }) {
  return (
    <div className="space-y-1 text-sm">
      <h3 className="font-medium">{titulo}</h3>
      {periodo.emFormacao ? (
        <p className="text-muted-foreground">Dados em formação</p>
      ) : (
        <ul className="space-y-1">
          <li>{contagem(periodo.doacoes, 'doação concluída', 'doações concluídas')}</li>
          <li>
            {contagem(periodo.instituicoes, 'instituição atendida', 'instituições atendidas')}
          </li>
          <li>{contagem(periodo.doadores, 'doador ativo', 'doadores ativos')}</li>
          {periodo.categorias.map(({ categoria, kg }) => (
            <li key={categoria}>{linhaDaCategoria(categoria, kg)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
