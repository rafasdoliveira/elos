import { useParams } from 'react-router'

import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { RetiradaDaOferta } from '@/modulos/ofertas'

import { Conversa } from './Conversa'

// Tela 5.5: o doador chega à conversa pela oferta aceita (SPEC-013, CA-2)
export function PaginaConversaDoDoador() {
  const { id = '' } = useParams()
  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Retirada da doação</h1>
        <LinkDeTexto to="/doador" className="text-sm">
          Voltar ao painel
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina>
        <RetiradaDaOferta id={id} />
        <Conversa lado={{ tipo: 'oferta', id }} />
      </ConteudoDaPagina>
    </Pagina>
  )
}
