import type { DetalheDaAuditoria } from '@elos/contratos'
import { useLocation, useParams } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina, Secao } from '@/compartilhado/paginas/Pagina'
import { Situacao } from '@/compartilhado/paginas/Situacao'

import { useConexaoDaAuditoria } from './consultas'
import { ROTULOS_DAS_PRIORIDADES, ROTULOS_DAS_PROPOSTAS, VISUAL_DAS_PROPOSTAS } from './formato'

function dataDaValidade(validade: string): string {
  const [ano, mes, dia] = validade.split('-')
  return `${dia}/${mes}/${ano}`
}

export function PaginaAuditoriaDaConexao() {
  const { id = '' } = useParams()
  const local = useLocation()
  const volta = (local.state as { volta?: string } | null)?.volta ?? '/admin/auditoria?aba=conexoes'
  const conexao = useConexaoDaAuditoria(id)

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <div>
          <LinkDeTexto to={volta} className="text-sm">
            Voltar para as conexões
          </LinkDeTexto>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Auditoria da conexão</h1>
        </div>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {conexao.isPending && <Carregando />}
        {conexao.isError && <Recusa>{mensagemDoErro(conexao.error)}</Recusa>}
        {conexao.isSuccess && <Detalhe detalhe={conexao.data} />}
      </ConteudoDaPagina>
    </Pagina>
  )
}

function Detalhe({ detalhe }: { detalhe: DetalheDaAuditoria }) {
  const { conexao, pontuacao, anteriores, linhaDoTempo, conversa } = detalhe
  const visualDaProposta = VISUAL_DAS_PROPOSTAS[conexao.situacao]
  return (
    <>
      <Secao>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">Resumo</h2>
          <Situacao tom={visualDaProposta.tom} icone={visualDaProposta.icone}>
            {ROTULOS_DAS_PROPOSTAS[conexao.situacao]}
          </Situacao>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Campo rotulo="Doador" valor={conexao.doador.razaoSocial} />
          <Campo rotulo="CNPJ do doador" valor={conexao.doador.cnpj} />
          <Campo rotulo="Instituição" valor={conexao.instituicao.razaoSocial} />
          <Campo rotulo="CNPJ da instituição" valor={conexao.instituicao.cnpj} />
          <Campo
            rotulo="Oferta"
            valor={`${conexao.oferta.produto} · ${ROTULOS_DAS_CATEGORIAS[conexao.oferta.categoria]}`}
          />
          <Campo rotulo="Validade" valor={dataDaValidade(conexao.oferta.validade)} />
          <Campo
            rotulo="Necessidade"
            valor={`${conexao.necessidade.descricao} · prioridade ${ROTULOS_DAS_PRIORIDADES[conexao.necessidade.prioridade]}`}
          />
          <Campo
            rotulo="Atendido"
            valor={`${conexao.necessidade.atendido} de ${conexao.necessidade.quantidade} ${conexao.necessidade.unidade}`}
          />
          <Campo rotulo="Proposta criada" valor={dataEHoraEmFortaleza(conexao.criadaEm)} />
          <Campo rotulo="Prazo" valor={dataEHoraEmFortaleza(conexao.prazo)} />
          <Campo
            rotulo="Respondida"
            valor={conexao.respondidaEm ? dataEHoraEmFortaleza(conexao.respondidaEm) : '—'}
          />
          <Campo
            rotulo="Chegada"
            valor={
              conexao.chegada === 'entrega'
                ? 'Entrega'
                : conexao.chegada === 'retirada'
                  ? 'Retirada'
                  : '—'
            }
          />
        </dl>
      </Secao>

      <Secao>
        <h2 className="text-lg font-semibold">Por que esta instituição</h2>
        <p className="text-sm">
          Pontuação total: <strong>{pontuacao.total}</strong>
        </p>
        <ul className="space-y-2 text-sm">
          {pontuacao.componentes.map((componente) => (
            <li key={componente.nome} className="flex flex-wrap gap-x-3">
              <span className="font-medium">{componente.nome}</span>
              <span>{componente.nota}</span>
              <span className="text-muted-foreground">{componente.frase}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm">
          {pontuacao.pesos
            ? `Pesos da configuração vigente no momento da proposta: prioridade ${pontuacao.pesos.prioridade}, urgência ${pontuacao.pesos.urgencia}, proximidade ${pontuacao.pesos.proximidade}, equidade ${pontuacao.pesos.equidade}.`
            : 'Pesos não registrados.'}
        </p>
        <div>
          <h3 className="font-medium">Instituições que vieram antes</h3>
          {anteriores.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Nenhuma instituição recusou ou deixou vencer antes desta.
            </p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm">
              {anteriores.map((anterior, indice) => (
                <li key={`${anterior.instituicao}-${indice}`}>
                  {anterior.instituicao} ·{' '}
                  {anterior.situacao === 'recusada' ? 'Recusou' : 'Deixou vencer'} em{' '}
                  {dataEHoraEmFortaleza(anterior.em)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Secao>

      <Secao>
        <h2 className="text-lg font-semibold">Linha do tempo</h2>
        <ol className="space-y-2 text-sm">
          {linhaDoTempo.map((evento, indice) => (
            <li key={`${evento.em}-${indice}`} className="flex flex-wrap gap-x-3">
              <span className="text-muted-foreground">{dataEHoraEmFortaleza(evento.em)}</span>
              <span>{evento.texto}</span>
            </li>
          ))}
        </ol>
      </Secao>

      <Secao>
        <h2 className="text-lg font-semibold">Conversa</h2>
        {conexao.chegada === 'entrega' ? (
          <p className="text-muted-foreground text-sm">
            A conversa existe só nas conexões por retirada.
          </p>
        ) : conversa.length === 0 ? (
          <p className="text-muted-foreground text-sm">Esta conexão não tem conversa.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {conversa.map((mensagem) => (
              <li key={mensagem.id} className="rounded-md border p-2">
                <p className="text-muted-foreground text-xs">
                  {mensagem.autor === 'doador' ? 'Doador' : 'Instituição'} ·{' '}
                  {dataEHoraEmFortaleza(mensagem.enviadaEm)}
                </p>
                <p className="break-words whitespace-pre-wrap">{mensagem.texto}</p>
                {mensagem.removida && (
                  <p className="text-muted-foreground text-xs italic">Removida pela moderação</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </>
  )
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{rotulo}</dt>
      <dd className="break-words">{valor}</dd>
    </div>
  )
}
