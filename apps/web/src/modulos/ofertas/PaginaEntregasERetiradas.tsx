import { ROTULOS_DA_SITUACAO_DA_ENTREGA, type ChegadaDoDoador } from '@elos/contratos'
import { Link } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import {
  CabecalhoDaPagina,
  ConteudoDaPagina,
  DescricaoDaPagina,
  Pagina,
  Secao,
  TituloDaPagina,
} from '@/compartilhado/paginas/Pagina'

import { useChegadas } from './consultas'

function destino({ oferta, forma }: ChegadaDoDoador): string {
  return `/doador/ofertas/${oferta}/${forma}`
}

function forma(chegada: ChegadaDoDoador): string {
  if (chegada.forma === 'retirada') return 'Retirada'
  return chegada.codigo ? `Entrega ${chegada.codigo}` : 'Entrega'
}

function situacao(chegada: ChegadaDoDoador): string {
  if (chegada.naoVaiAcontecer) return 'Não vai mais acontecer'
  if (chegada.forma === 'retirada') {
    return chegada.retiradaEm ? 'Retirada concluída' : 'Aguardando retirada'
  }
  return ROTULOS_DA_SITUACAO_DA_ENTREGA[chegada.situacao ?? 'recebido']
}

// "Entregas e retiradas" do doador (SPEC-028, CA-4 a CA-6; protótipo, ajuste D7). Nada da instituição
export function PaginaEntregasERetiradas() {
  const chegadas = useChegadas()
  return (
    <Pagina>
      <CabecalhoDaPagina>
        <div>
          <TituloDaPagina>Entregas e retiradas</TituloDaPagina>
          <DescricaoDaPagina>
            Acompanhe como cada doação aceita chega à instituição.
          </DescricaoDaPagina>
        </div>
      </CabecalhoDaPagina>
      <ConteudoDaPagina>
        <Secao>
          {chegadas.isPending && <Carregando />}
          {chegadas.isError && <Recusa>{mensagemDoErro(chegadas.error)}</Recusa>}
          {chegadas.data?.length === 0 && (
            <p className="text-muted-foreground text-sm">
              Nenhuma entrega ou retirada ainda. Elas aparecem aqui depois que uma instituição
              aceita a sua doação.
            </p>
          )}
          {chegadas.data && chegadas.data.length > 0 && (
            <ul aria-label="Entregas e retiradas" className="divide-y">
              {chegadas.data.map((chegada) => (
                <li key={chegada.oferta}>
                  <Link
                    to={destino(chegada)}
                    className="hover:bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-md px-2 py-3"
                  >
                    <span className="space-y-0.5">
                      <span className="block font-medium">{chegada.produto}</span>
                      <span className="text-muted-foreground block text-sm">{forma(chegada)}</span>
                    </span>
                    <span className="text-sm">{situacao(chegada)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Secao>
      </ConteudoDaPagina>
    </Pagina>
  )
}
