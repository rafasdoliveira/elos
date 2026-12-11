import {
  situacaoDaNecessidade,
  type NecessidadeDaInstituicao,
  type SituacaoDaNecessidade,
} from '@elos/contratos'
import { ListChecks } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { mensagemDoErro } from '@/compartilhado/api'
import { useGuardadoSemConexao } from '@/compartilhado/guardados'
import { IconeDaCategoria } from '@/compartilhado/paginas/Icones'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { Aviso, Carregando, Recusa, Vazio } from '@/compartilhado/paginas/Moldura'
import { AvisoSemConexao, SemDadosGuardados } from '@/compartilhado/paginas/SemConexao'
import { Button } from '@/components/ui/button'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { useEncerrarNecessidade, useNecessidades } from './consultas'
import {
  ABAS,
  dataDoDia,
  prioridadePorExtenso,
  quantidadeAtendida,
  textoDoEncerramento,
} from './formato'

// O aviso do registro e da edição chega no state da navegação
export type EstadoDaLista = { aviso?: string } | null

// Tela 2.6, "Necessidades" (SPEC-006, CA-11 a CA-18). A aba fica na URL, para voltar a ela
export function PaginaNecessidades() {
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico: senão volta ao recarregar a página ou voltar e avançar
  const [estado, setEstado] = useState(() => location.state as EstadoDaLista)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])
  const [parametros, setParametros] = useSearchParams()
  const lida = situacaoDaNecessidade.safeParse(parametros.get('situacao'))
  const situacao: SituacaoDaNecessidade = lida.success ? lida.data : 'aberta'
  const encerrar = useEncerrarNecessidade()
  const [encerrando, setEncerrando] = useState<NecessidadeDaInstituicao>()
  const [encerrada, setEncerrada] = useState(false)

  // O diálogo fica aberto até a resposta: com o botão desabilitado, não sai um segundo pedido
  function confirmarEncerramento(necessidade: NecessidadeDaInstituicao) {
    setEncerrada(false)
    encerrar.mutate(necessidade.id, {
      // Um aviso por vez: o do registro ou da edição dá lugar ao do encerramento
      onSuccess: () => {
        setEstado(null)
        setEncerrada(true)
      },
      onSettled: () => setEncerrando(undefined),
    })
  }

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Necessidades</h1>
        <LinkDeTexto to="/instituicao" className="text-sm">
          Voltar ao painel
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {estado?.aviso && <Aviso tom="sucesso">{estado.aviso}</Aviso>}
        {encerrada && <Aviso tom="sucesso">Necessidade encerrada.</Aviso>}
        {encerrar.isError && <Recusa>{mensagemDoErro(encerrar.error)}</Recusa>}

        <Tabs
          value={situacao}
          onValueChange={(valor) => setParametros({ situacao: valor }, { replace: true })}
        >
          <TabsList className="grid w-full grid-cols-2 group-data-[orientation=horizontal]/tabs:h-auto sm:grid-cols-4">
            {ABAS.map((aba) => (
              <TabsTrigger key={aba.situacao} value={aba.situacao} className="min-h-9 sm:min-h-7">
                {aba.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {situacao === 'aberta' && (
          <Button asChild>
            <Link to="/instituicao/necessidades/nova">Nova necessidade</Link>
          </Button>
        )}
        <Lista situacao={situacao} aoEncerrar={setEncerrando} />
      </ConteudoDaPagina>

      <Dialog
        open={encerrando !== undefined}
        onOpenChange={(aberto) => {
          if (!aberto && !encerrar.isPending) setEncerrando(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Encerrar a necessidade?</DialogTitle>
            <DialogDescription>
              {encerrando && `A necessidade de ${encerrando.descricao} deixa de receber doações.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={encerrar.isPending}
              onClick={() => setEncerrando(undefined)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={encerrar.isPending}
              onClick={() => encerrando && confirmarEncerramento(encerrando)}
            >
              Encerrar necessidade
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Pagina>
  )
}

function Lista({
  situacao,
  aoEncerrar,
}: {
  situacao: SituacaoDaNecessidade
  aoEncerrar: (necessidade: NecessidadeDaInstituicao) => void
}) {
  const necessidades = useNecessidades(situacao)
  // Sem conexão, a última lista guardada desta aba, com a hora (SPEC-018, CA-4)
  const semConexao = useGuardadoSemConexao(`necessidades:${situacao}`, necessidades)
  if (semConexao && !semConexao.em) return <SemDadosGuardados />
  if (semConexao?.em) {
    return (
      <>
        <AvisoSemConexao em={semConexao.em} />
        <Itens necessidades={semConexao.dados} aoEncerrar={aoEncerrar} />
      </>
    )
  }
  if (necessidades.isPending) return <Carregando />
  if (necessidades.isError) {
    return (
      <Recusa aoTentar={() => void necessidades.refetch()}>
        {mensagemDoErro(necessidades.error)}
      </Recusa>
    )
  }
  return <Itens necessidades={necessidades.data} aoEncerrar={aoEncerrar} />
}

function Itens({
  necessidades,
  aoEncerrar,
}: {
  necessidades: NecessidadeDaInstituicao[]
  aoEncerrar: (necessidade: NecessidadeDaInstituicao) => void
}) {
  if (necessidades.length === 0) {
    return (
      <Vazio icone={ListChecks} titulo="Nenhuma necessidade aqui.">
        Registre o que a instituição precisa, e a plataforma procura doações que combinem.
      </Vazio>
    )
  }
  return (
    <ul className="divide-y">
      {necessidades.map((necessidade) => (
        <Item key={necessidade.id} necessidade={necessidade} aoEncerrar={aoEncerrar} />
      ))}
    </ul>
  )
}

function Item({
  necessidade,
  aoEncerrar,
}: {
  necessidade: NecessidadeDaInstituicao
  aoEncerrar: (necessidade: NecessidadeDaInstituicao) => void
}) {
  const encerramento = textoDoEncerramento(necessidade)
  return (
    <li className="flex gap-3 py-4">
      <IconeDaCategoria categoria={necessidade.categoria} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium break-words">{necessidade.descricao}</span>
          <span className="text-sm font-medium">{quantidadeAtendida(necessidade)}</span>
        </div>
        <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>{ROTULOS_DAS_CATEGORIAS[necessidade.categoria]}</span>
          <span>{prioridadePorExtenso(necessidade.prioridade)}</span>
          {necessidade.dataLimite && <span>Até {dataDoDia(necessidade.dataLimite)}</span>}
        </div>
        {encerramento && <p className="text-sm">{encerramento}</p>}
        {/* Só a aberta muda; a api recusa as outras do mesmo jeito (CA-18) */}
        {necessidade.situacao === 'aberta' && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`/instituicao/necessidades/${necessidade.id}/editar`}>Editar</Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => aoEncerrar(necessidade)}>
              Encerrar
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}
