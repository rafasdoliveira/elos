import type {
  ConexaoNaAuditoria,
  FiltroDeConexoesDaAuditoria,
  FiltroDeNecessidadesDaAuditoria,
  FiltroDeOfertasDaAuditoria,
  NecessidadeNaAuditoria,
  OfertaNaAuditoria,
  SituacaoDaNecessidade,
} from '@elos/contratos'
import { ClipboardList, Link2, PackageSearch, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { cnpjComMascara } from '@/compartilhado/documentos'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Carregando, Recusa, Vazio } from '@/compartilhado/paginas/Moldura'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { IconeDaCategoria } from '@/compartilhado/paginas/Icones'
import { Situacao } from '@/compartilhado/paginas/Situacao'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import {
  useConexoesDaAuditoria,
  useNecessidadesDaAuditoria,
  useOfertasDaAuditoria,
} from './consultas'
import {
  chegadaDaConexao,
  ROTULOS_DAS_OFERTAS,
  ROTULOS_DAS_PRIORIDADES,
  ROTULOS_DAS_PROPOSTAS,
  VISUAL_DAS_OFERTAS,
  VISUAL_DAS_PROPOSTAS,
} from './formato'

const ABAS = [
  { valor: 'ofertas', rotulo: 'Ofertas' },
  { valor: 'necessidades', rotulo: 'Necessidades' },
  { valor: 'conexoes', rotulo: 'Conexões' },
] as const

type Aba = (typeof ABAS)[number]['valor']

const SITUACOES_DAS_OFERTAS = [
  'disponivel',
  'em-proposta',
  'conectada',
  'concluida',
  'expirada',
  'cancelada',
] as const

const SITUACOES_DAS_NECESSIDADES = ['aberta', 'em-andamento', 'atendida', 'encerrada'] as const

const SITUACOES_DAS_PROPOSTAS = ['pendente', 'aceita', 'recusada', 'expirada', 'devolvida'] as const

const CATEGORIAS = ['alimentos', 'higiene', 'limpeza', 'outros'] as const

const ROTULOS_DAS_NECESSIDADES: Record<SituacaoDaNecessidade, string> = {
  aberta: 'Aberta',
  'em-andamento': 'Em andamento',
  atendida: 'Atendida',
  encerrada: 'Encerrada',
}

function dataDaValidade(validade: string): string {
  const [ano, mes, dia] = validade.split('-')
  return `${dia}/${mes}/${ano}`
}

export function PaginaAuditoria() {
  const [parametros, setParametros] = useSearchParams()
  const aba = (ABAS.find((item) => item.valor === parametros.get('aba'))?.valor ?? 'ofertas') as Aba
  const situacao = parametros.get('situacao') ?? ''
  const categoria = parametros.get('categoria') ?? ''
  const busca = parametros.get('busca') ?? ''
  const filtros = {
    situacao: situacao || undefined,
    categoria: categoria || undefined,
    busca: busca || undefined,
  }

  const ofertas = useOfertasDaAuditoria(filtros as FiltroDeOfertasDaAuditoria, aba === 'ofertas')
  const necessidades = useNecessidadesDaAuditoria(
    filtros as FiltroDeNecessidadesDaAuditoria,
    aba === 'necessidades',
  )
  const conexoes = useConexoesDaAuditoria(
    { situacao: filtros.situacao, busca: filtros.busca } as FiltroDeConexoesDaAuditoria,
    aba === 'conexoes',
  )

  function atualizar(mudancas: Record<string, string>): void {
    const proximos = new URLSearchParams(parametros)
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor) proximos.set(chave, valor)
      else proximos.delete(chave)
    }
    setParametros(proximos)
  }

  function trocarAba(valor: string): void {
    setParametros({ aba: valor })
  }

  function limpar(): void {
    setParametros({ aba })
  }

  const temFiltro = Boolean(situacao || categoria || busca)

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Auditoria</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Ofertas, necessidades e conexões de toda a plataforma.
          </p>
        </div>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        <Tabs value={aba} onValueChange={trocarAba}>
          <TabsList>
            {ABAS.map((item) => (
              <TabsTrigger key={item.valor} value={item.valor}>
                {item.rotulo}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Input
              aria-label="Buscar por razão social ou CNPJ"
              placeholder="Buscar por razão social ou CNPJ"
              value={busca}
              onChange={(evento) => atualizar({ busca: evento.target.value })}
            />
          </div>
          <NativeSelect
            aria-label="Situação"
            value={situacao}
            onChange={(evento) => atualizar({ situacao: evento.target.value })}
          >
            <NativeSelectOption value="">Todas as situações</NativeSelectOption>
            {aba === 'ofertas' &&
              SITUACOES_DAS_OFERTAS.map((valor) => (
                <NativeSelectOption key={valor} value={valor}>
                  {ROTULOS_DAS_OFERTAS[valor]}
                </NativeSelectOption>
              ))}
            {aba === 'necessidades' &&
              SITUACOES_DAS_NECESSIDADES.map((valor) => (
                <NativeSelectOption key={valor} value={valor}>
                  {ROTULOS_DAS_NECESSIDADES[valor]}
                </NativeSelectOption>
              ))}
            {aba === 'conexoes' &&
              SITUACOES_DAS_PROPOSTAS.map((valor) => (
                <NativeSelectOption key={valor} value={valor}>
                  {ROTULOS_DAS_PROPOSTAS[valor]}
                </NativeSelectOption>
              ))}
          </NativeSelect>
          {aba !== 'conexoes' && (
            <NativeSelect
              aria-label="Categoria"
              value={categoria}
              onChange={(evento) => atualizar({ categoria: evento.target.value })}
            >
              <NativeSelectOption value="">Todas as categorias</NativeSelectOption>
              {CATEGORIAS.map((valor) => (
                <NativeSelectOption key={valor} value={valor}>
                  {ROTULOS_DAS_CATEGORIAS[valor]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </div>
        {temFiltro && (
          <Button type="button" variant="outline" size="sm" onClick={limpar}>
            Limpar filtros
          </Button>
        )}

        {aba === 'ofertas' && <ListaDeOfertas consulta={ofertas} comFiltro={temFiltro} />}
        {aba === 'necessidades' && (
          <ListaDeNecessidades consulta={necessidades} comFiltro={temFiltro} />
        )}
        {aba === 'conexoes' && (
          <ListaDeConexoes
            consulta={conexoes}
            comFiltro={temFiltro}
            volta={`/admin/auditoria?${parametros.toString()}`}
          />
        )}
      </ConteudoDaPagina>
    </Pagina>
  )
}

function ListaDeOfertas({
  consulta,
  comFiltro,
}: {
  consulta: ReturnType<typeof useOfertasDaAuditoria>
  comFiltro: boolean
}) {
  if (consulta.isPending) return <Carregando />
  if (consulta.isError)
    return (
      <Recusa aoTentar={() => void consulta.refetch()}>{mensagemDoErro(consulta.error)}</Recusa>
    )
  if (consulta.data.length === 0) {
    return (
      <Vazio icone={PackageSearch}>
        {comFiltro
          ? 'Nenhuma oferta encontrada com esses filtros.'
          : 'Nenhuma oferta cadastrada ainda. Quando um doador publicar uma oferta, ela aparece aqui.'}
      </Vazio>
    )
  }
  return (
    <ul className="divide-y rounded-md border">
      {consulta.data.map((oferta) => (
        <LinhaDaOferta key={oferta.id} oferta={oferta} />
      ))}
    </ul>
  )
}

function LinhaDaOferta({ oferta }: { oferta: OfertaNaAuditoria }) {
  const visual = VISUAL_DAS_OFERTAS[oferta.situacao]
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
      <span className="font-medium">{oferta.doador.razaoSocial}</span>
      <span className="text-muted-foreground text-xs">{cnpjComMascara(oferta.doador.cnpj)}</span>
      <span>{oferta.produto}</span>
      <span className="text-muted-foreground flex items-center gap-1.5">
        <IconeDaCategoria categoria={oferta.categoria} />
        {ROTULOS_DAS_CATEGORIAS[oferta.categoria]}
      </span>
      <Situacao tom={visual.tom} icone={visual.icone}>
        {ROTULOS_DAS_OFERTAS[oferta.situacao]}
      </Situacao>
      <span className="text-muted-foreground ml-auto">
        Validade {dataDaValidade(oferta.validade)}
      </span>
    </li>
  )
}

function ListaDeNecessidades({
  consulta,
  comFiltro,
}: {
  consulta: ReturnType<typeof useNecessidadesDaAuditoria>
  comFiltro: boolean
}) {
  if (consulta.isPending) return <Carregando />
  if (consulta.isError)
    return (
      <Recusa aoTentar={() => void consulta.refetch()}>{mensagemDoErro(consulta.error)}</Recusa>
    )
  if (consulta.data.length === 0) {
    return (
      <Vazio icone={ClipboardList}>
        {comFiltro
          ? 'Nenhuma necessidade encontrada com esses filtros.'
          : 'Nenhuma necessidade cadastrada ainda. Quando uma instituição registrar uma necessidade, ela aparece aqui.'}
      </Vazio>
    )
  }
  return (
    <ul className="divide-y rounded-md border">
      {consulta.data.map((necessidade) => (
        <LinhaDaNecessidade key={necessidade.id} necessidade={necessidade} />
      ))}
    </ul>
  )
}

function LinhaDaNecessidade({ necessidade }: { necessidade: NecessidadeNaAuditoria }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
      <span className="font-medium">{necessidade.instituicao.razaoSocial}</span>
      <span className="text-muted-foreground text-xs">
        {cnpjComMascara(necessidade.instituicao.cnpj)}
      </span>
      <span>{necessidade.descricao}</span>
      <span className="text-muted-foreground flex items-center gap-1.5">
        <IconeDaCategoria categoria={necessidade.categoria} />
        {ROTULOS_DAS_CATEGORIAS[necessidade.categoria]}
      </span>
      <span>Prioridade {ROTULOS_DAS_PRIORIDADES[necessidade.prioridade]}</span>
      <span className="text-muted-foreground">
        {necessidade.atendido} de {necessidade.quantidade} {necessidade.unidade}
      </span>
      <span className="text-muted-foreground ml-auto">
        {ROTULOS_DAS_NECESSIDADES[necessidade.situacao]}
      </span>
    </li>
  )
}

function ListaDeConexoes({
  consulta,
  comFiltro,
  volta,
}: {
  consulta: ReturnType<typeof useConexoesDaAuditoria>
  comFiltro: boolean
  volta: string
}) {
  if (consulta.isPending) return <Carregando />
  if (consulta.isError)
    return (
      <Recusa aoTentar={() => void consulta.refetch()}>{mensagemDoErro(consulta.error)}</Recusa>
    )
  if (consulta.data.length === 0) {
    return (
      <Vazio icone={Link2}>
        {comFiltro
          ? 'Nenhuma conexão encontrada com esses filtros.'
          : 'Nenhuma conexão feita ainda. Quando uma oferta encontrar uma necessidade, a conexão aparece aqui.'}
      </Vazio>
    )
  }
  return (
    <ul className="divide-y rounded-md border">
      {consulta.data.map((conexao) => (
        <LinhaDaConexao key={conexao.id} conexao={conexao} volta={volta} />
      ))}
    </ul>
  )
}

function LinhaDaConexao({ conexao, volta }: { conexao: ConexaoNaAuditoria; volta: string }) {
  const visual = VISUAL_DAS_PROPOSTAS[conexao.situacao]
  const chegada = chegadaDaConexao(conexao)
  return (
    <li>
      <Link
        to={`/admin/auditoria/conexoes/${conexao.id}`}
        state={{ volta }}
        className="hover:bg-muted flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm"
      >
        <span className="font-medium">{conexao.doador.razaoSocial}</span>
        <span className="text-muted-foreground text-xs">{cnpjComMascara(conexao.doador.cnpj)}</span>
        <span>{conexao.produto}</span>
        <span className="text-muted-foreground">→</span>
        <span className="font-medium">{conexao.instituicao.razaoSocial}</span>
        <span className="text-muted-foreground text-xs">
          {cnpjComMascara(conexao.instituicao.cnpj)}
        </span>
        <span>{conexao.necessidade.descricao}</span>
        <Situacao tom={visual.tom} icone={visual.icone}>
          {ROTULOS_DAS_PROPOSTAS[conexao.situacao]}
        </Situacao>
        {chegada && (
          <Situacao tom={chegada.tom} icone={chegada.icone}>
            {chegada.texto}
          </Situacao>
        )}
        <span className="text-muted-foreground ml-auto">
          Prazo {dataEHoraEmFortaleza(conexao.prazo)}
        </span>
        <Search className="text-muted-foreground size-4" aria-hidden />
      </Link>
    </li>
  )
}
