import { ImpactoProprio } from './ImpactoProprio'
import { useImpactoDaInstituicao } from './consultas'

// Cartão do painel da instituição, só com o que ela recebeu (SPEC-016)
export function OQueRecebemos() {
  const impacto = useImpactoDaInstituicao()
  if (!impacto.isSuccess) return null
  return (
    <ImpactoProprio
      id="o-que-recebemos"
      textos={{
        titulo: 'O que recebemos',
        singular: 'doação recebida',
        plural: 'doações recebidas',
        semNenhuma: 'Seus números aparecem depois da primeira doação recebida.',
        semNoMes: 'Nenhuma doação recebida este mês.',
      }}
      {...impacto.data}
    />
  )
}
