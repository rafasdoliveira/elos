import { ROTULOS_DOS_MOTIVOS, situacaoDaDenuncia, type SituacaoDaDenuncia } from '@elos/contratos'
import { Link, useSearchParams } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { useDenuncias } from './consultas'
import { LADOS, textoDoEncerramento } from './formato'

const ABAS: { situacao: SituacaoDaDenuncia; aba: string; rotulo: string; vazia: string }[] = [
  { situacao: 'aberta', aba: 'abertas', rotulo: 'Abertas', vazia: 'Nenhuma denúncia aberta.' },
  {
    situacao: 'encerrada',
    aba: 'encerradas',
    rotulo: 'Encerradas',
    vazia: 'Nenhuma denúncia encerrada.',
  },
]

// "Denúncias" (SPEC-022, tela 4.3; CA-6, CA-7 e CA-9). A aba fica na URL, para voltar a ela
export function PaginaDenuncias() {
  const [parametros, setParametros] = useSearchParams()
  const aba = ABAS.find((a) => a.aba === parametros.get('aba')) ?? ABAS[0]
  const situacao = situacaoDaDenuncia.parse(aba?.situacao)

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Denúncias</h1>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        <Tabs
          value={aba?.aba}
          onValueChange={(valor) => setParametros({ aba: valor }, { replace: true })}
        >
          <TabsList>
            {ABAS.map((a) => (
              <TabsTrigger key={a.aba} value={a.aba}>
                {a.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Lista situacao={situacao} vazia={aba?.vazia ?? ''} />
      </ConteudoDaPagina>
    </Pagina>
  )
}

function Lista({ situacao, vazia }: { situacao: SituacaoDaDenuncia; vazia: string }) {
  const lista = useDenuncias(situacao)
  if (lista.isPending) return <Carregando />
  if (lista.isError)
    return <Recusa aoTentar={() => void lista.refetch()}>{mensagemDoErro(lista.error)}</Recusa>
  if (lista.data.length === 0) return <p className="text-muted-foreground text-sm">{vazia}</p>
  return (
    <ul className="divide-y rounded-md border">
      {lista.data.map((denuncia) => (
        <li key={denuncia.id} className="space-y-1 p-3 text-sm">
          <div className="flex flex-wrap gap-x-3">
            <span className="font-medium">{dataEHoraEmFortaleza(denuncia.criadaEm)}</span>
            <span>{ROTULOS_DOS_MOTIVOS[denuncia.motivo]}</span>
            <span className="text-muted-foreground">{`Conexão ${denuncia.conexao}`}</span>
          </div>
          <p className="text-muted-foreground">{`Denunciada por: ${LADOS[denuncia.denunciante]}`}</p>
          <p className="break-words">
            <Link to={denuncia.id} className="underline underline-offset-4">
              {denuncia.trecho}
            </Link>
          </p>
          {denuncia.encerramento && (
            <>
              <p className="font-medium">{textoDoEncerramento(denuncia.encerramento)}</p>
              <p className="break-words">{denuncia.encerramento.observacao}</p>
            </>
          )}
        </li>
      ))}
    </ul>
  )
}
