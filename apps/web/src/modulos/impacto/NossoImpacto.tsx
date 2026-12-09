import { ImpactoProprio } from './ImpactoProprio'
import { useImpactoDoDoador } from './consultas'

// Cartão do painel do doador, só com os números dele (SPEC-015)
export function NossoImpacto() {
  const impacto = useImpactoDoDoador()
  if (!impacto.isSuccess) return null
  return (
    <ImpactoProprio
      id="nosso-impacto"
      textos={{
        titulo: 'Nosso impacto',
        singular: 'doação concluída',
        plural: 'doações concluídas',
        semNenhuma: 'Seus números aparecem depois da primeira doação concluída.',
        semNoMes: 'Nenhuma doação concluída este mês.',
      }}
      {...impacto.data}
    />
  )
}
