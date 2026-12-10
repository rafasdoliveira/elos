import {
  FRASES_DA_COLETA_QUE_NAO_VEM,
  ROTULOS_DA_SITUACAO_DA_ENTREGA,
  type EntregaDoDoador,
} from '@elos/contratos'
import { Link, useParams } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import {
  CabecalhoDaPagina,
  ConteudoDaPagina,
  DescricaoDaPagina,
  Pagina,
  Secao,
  TituloDaPagina,
} from '@/compartilhado/paginas/Pagina'
import { Button } from '@/components/ui/button'

import { useEntregaDaOferta } from './consultas'
import { DESTINO_ANONIMO } from './formato'

// O que a situação diz ao doador: quando o entregador vem, ou que ele não vem mais (CA-7 a CA-15)
function andamento(entrega: EntregaDoDoador): string | undefined {
  if (entrega.fim === 'retirada') return FRASES_DA_COLETA_QUE_NAO_VEM.retirada
  if (entrega.fim === 'validade') return FRASES_DA_COLETA_QUE_NAO_VEM.validade
  if (entrega.fim) return FRASES_DA_COLETA_QUE_NAO_VEM.devolvida
  switch (entrega.situacao) {
    case 'recebido':
      return 'Procurando um entregador.'
    case 'entregador-designado':
      return entrega.coletaPrevistaEm
        ? `Previsão de chegada do entregador: ${dataEHoraEmFortaleza(entrega.coletaPrevistaEm)}`
        : undefined
    case 'cancelado':
      return FRASES_DA_COLETA_QUE_NAO_VEM.cancelado
    case 'sem-entregador':
      return entrega.proximaTentativaEm
        ? `Ainda sem entregador. Vamos tentar de novo em ${dataEHoraEmFortaleza(entrega.proximaTentativaEm)}.`
        : undefined
    case 'entregue':
      return entrega.entregueEm
        ? `Entregue em ${dataEHoraEmFortaleza(entrega.entregueEm)}. Obrigado pela doação!`
        : undefined
    default:
      return undefined
  }
}

// Tela 3.5: a entrega da oferta, para o doador acompanhar a coleta (SPEC-028). Nada da instituição
export function PaginaEntregaDaOferta() {
  const { id = '' } = useParams()
  const consulta = useEntregaDaOferta(id)
  const entrega = consulta.data
  return (
    <Pagina estreita>
      <CabecalhoDaPagina>
        <div>
          <TituloDaPagina>
            {entrega?.codigo ? `Entrega ${entrega.codigo}` : 'Entrega'}
          </TituloDaPagina>
          {entrega && <DescricaoDaPagina>{entrega.produto}</DescricaoDaPagina>}
        </div>
      </CabecalhoDaPagina>
      <ConteudoDaPagina>
        {consulta.isPending && <Carregando />}
        {consulta.isError && <Recusa>{mensagemDoErro(consulta.error)}</Recusa>}
        {entrega && <Detalhe id={id} entrega={entrega} />}
      </ConteudoDaPagina>
    </Pagina>
  )
}

function Detalhe({ id, entrega }: { id: string; entrega: EntregaDoDoador }) {
  const texto = andamento(entrega)
  return (
    <Secao>
      {entrega.codigo && !entrega.fim && (
        <p className="text-sm">Confira este código com o entregador.</p>
      )}
      <p className="text-muted-foreground text-sm">{DESTINO_ANONIMO}</p>
      {texto && <Aviso>{texto}</Aviso>}
      {entrega.fim === 'retirada' && (
        <Button asChild variant="outline">
          <Link to={`/doador/ofertas/${id}/retirada`}>Ver a retirada</Link>
        </Button>
      )}
      {entrega.historico.length > 0 ? (
        <ol aria-label="Histórico da entrega" className="space-y-1 text-sm">
          {entrega.historico.map(({ situacao, em }) => (
            <li key={`${situacao}-${em}`}>
              <span>{ROTULOS_DA_SITUACAO_DA_ENTREGA[situacao]}</span>{' '}
              <time dateTime={em} className="text-muted-foreground">
                {dataEHoraEmFortaleza(em)}
              </time>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm">{ROTULOS_DA_SITUACAO_DA_ENTREGA[entrega.situacao]}</p>
      )}
    </Secao>
  )
}
