import { zodResolver } from '@hookform/resolvers/zod'
import {
  MENSAGEM_DE_COTACAO_INDISPONIVEL,
  ROTULOS_DA_SITUACAO_DA_ENTREGA,
  pedidoDeEntregaDaProposta,
  type CotacaoDaProposta,
  type MotivoSemEntrega,
  type PropostaDaInstituicao,
  type SituacaoDaEntrega,
} from '@elos/contratos'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import type { z } from 'zod'

import { ErroDaApi, mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { useConectado } from '@/compartilhado/guardados'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'

import {
  useConfirmarValor,
  useCotacao,
  useDesistirDaDoacao,
  useEscolherRetirada,
  usePedirEntrega,
  useTrocarPorRetirada,
} from './consultas'
import { AVISO_DA_DESISTENCIA } from './formato'
import type { EstadoDaLista } from './PaginaPropostas'

const MOTIVOS: Record<MotivoSemEntrega, string> = {
  refrigerado: 'Item refrigerado: a entrega não é oferecida.',
  limite: 'Acima do limite do carro: a entrega não é oferecida.',
  dados: 'Esta doação não tem os dados para a entrega: só a retirada.',
}

const SITUACOES = ROTULOS_DA_SITUACAO_DA_ENTREGA

const VEICULOS = { moto: 'Entrega de moto', carro: 'Entrega de carro' } as const

// Sem Intl: o "R$" dele vem com espaço inseparável, diferente do texto da spec
function emReais(centavos: number): string {
  return `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`
}

function valorSimulado(centavos: number): string {
  return `Valor: ${emReais(centavos)} (pagamento simulado)`
}

// Depois do aceite: a entrega pedida, o motivo de só haver a retirada, ou a escolha (SPEC-019)
export function ComoChega({ proposta }: { proposta: PropostaDaInstituicao }) {
  if (proposta.situacao !== 'aceita') return null
  if (proposta.entrega) return <Entrega proposta={proposta} />
  if (proposta.chegada === 'retirada') {
    if (!proposta.semEntrega || proposta.semEntrega === 'dados') return null
    return <Aviso>{MOTIVOS[proposta.semEntrega]}</Aviso>
  }
  return <Escolha proposta={proposta} />
}

type EntregaDaProposta = NonNullable<PropostaDaInstituicao['entrega']>

function Entrega({ proposta }: { proposta: PropostaDaInstituicao }) {
  const { entrega } = proposta
  if (!entrega) return null
  return (
    <section aria-labelledby="entrega" className="space-y-2">
      <h2 id="entrega" className="font-semibold">
        Entrega {entrega.codigo}
      </h2>
      {entrega.historico && (
        <ol aria-label="Histórico da entrega" className="space-y-1 text-sm">
          {entrega.historico.map(({ situacao, em }) => (
            <li key={`${situacao}-${em}`}>
              <span>{SITUACOES[situacao]}</span>{' '}
              <time dateTime={em} className="text-muted-foreground">
                {dataEHoraEmFortaleza(em)}
              </time>
            </li>
          ))}
        </ol>
      )}
      {proposta.entregueEm ? (
        <>
          <p className="text-sm">
            Entrega concluída em {dataEHoraEmFortaleza(proposta.entregueEm)}
          </p>
          {proposta.quantidadeAceita && (
            <p className="text-sm">
              Necessidade atualizada: {proposta.quantidadeAceita} {proposta.necessidade.unidade} de{' '}
              {proposta.necessidade.descricao}.
            </p>
          )}
        </>
      ) : (
        !entrega.historico && <p className="text-sm">{SITUACOES[entrega.situacao]}</p>
      )}
      {entrega.falha && <Falha id={proposta.id} entrega={entrega} falha={entrega.falha} />}
      <p className="text-muted-foreground text-sm">{valorSimulado(entrega.valorEmCentavos)}</p>
    </section>
  )
}

function mensagemDaFalha(
  situacao: SituacaoDaEntrega,
  falha: NonNullable<EntregaDaProposta['falha']>,
): string | undefined {
  if (falha.validadeVencida) {
    return 'A validade da doação terminou. Não vamos tentar a entrega de novo.'
  }
  if (!falha.proximaTentativaEm) return undefined
  const quando = dataEHoraEmFortaleza(falha.proximaTentativaEm)
  if (falha.novaCotacao) {
    const { valorEmCentavos, confirmadoEmCentavos } = falha.novaCotacao
    return `A nova cotação saiu por ${emReais(valorEmCentavos)}, acima dos ${emReais(confirmadoEmCentavos)} que você confirmou. Vamos tentar de novo em ${quando}.`
  }
  if (situacao === 'cancelado') {
    return 'O entregador cancelou a entrega. Estamos fazendo um novo pedido.'
  }
  return `Sem entregador disponível. Vamos tentar de novo em ${quando}.`
}

// A entrega sem entregador ou cancelada: o que a plataforma vai fazer e a saída pela retirada
// (SPEC-025, CA-5 a CA-15)
function Falha({
  id,
  entrega,
  falha,
}: {
  id: string
  entrega: EntregaDaProposta
  falha: NonNullable<EntregaDaProposta['falha']>
}) {
  const trocar = useTrocarPorRetirada()
  const conectado = useConectado()
  const confirmar = useConfirmarValor()
  const desistir = useDesistirDaDoacao()
  const navegar = useNavigate()
  const [trocando, setTrocando] = useState(false)
  const [desistindo, setDesistindo] = useState(false)
  const novoValor = falha.novaCotacao?.valorEmCentavos
  const mensagem = mensagemDaFalha(entrega.situacao, falha)

  function confirmarDesistencia() {
    desistir.mutate(id, {
      onSuccess: () => {
        const estado: EstadoDaLista = { aviso: AVISO_DA_DESISTENCIA }
        void navegar('/instituicao/propostas', { state: estado })
      },
      onSettled: () => setDesistindo(false),
    })
  }

  return (
    <>
      {mensagem && <Aviso>{mensagem}</Aviso>}
      {falha.esperaAte && (
        <p className="text-sm">
          Se a entrega não sair até {dataEHoraEmFortaleza(falha.esperaAte)}, a doação passa para
          outra instituição.
        </p>
      )}
      {confirmar.isError && <Recusa>{mensagemDoErro(confirmar.error)}</Recusa>}
      {desistir.isError && <Recusa>{mensagemDoErro(desistir.error)}</Recusa>}
      {trocar.isError && <Recusa>{mensagemDoErro(trocar.error)}</Recusa>}
      {falha.podeTrocar && (
        <div className="flex flex-wrap gap-2">
          {novoValor && (
            <Button
              disabled={!conectado || confirmar.isPending}
              onClick={() => confirmar.mutate({ id, valorEmCentavos: novoValor })}
            >
              Confirmar {emReais(novoValor)}
            </Button>
          )}
          <Button variant="outline" disabled={!conectado} onClick={() => setTrocando(true)}>
            Trocar para retirada
          </Button>
          {novoValor && (
            <Button variant="outline" disabled={!conectado} onClick={() => setDesistindo(true)}>
              Desistir da doação
            </Button>
          )}
        </div>
      )}
      <Dialog
        open={desistindo}
        onOpenChange={(aberto) => {
          if (!aberto && !desistir.isPending) setDesistindo(false)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desistir da doação?</DialogTitle>
            <DialogDescription>
              Ela vai para outra instituição, e isso não reduz a sua pontuação.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={desistir.isPending}
              onClick={() => setDesistindo(false)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={desistir.isPending || !conectado}
              onClick={confirmarDesistencia}
            >
              Confirmar desistência
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={trocando}
        onOpenChange={(aberto) => {
          if (!aberto && !trocar.isPending) setTrocando(false)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trocar a entrega pela retirada?</DialogTitle>
            <DialogDescription>Você busca a doação no endereço do doador.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={trocar.isPending}
              onClick={() => setTrocando(false)}
            >
              Voltar
            </Button>
            <Button
              disabled={trocar.isPending || !conectado}
              onClick={() => trocar.mutate(id, { onSettled: () => setTrocando(false) })}
            >
              Confirmar troca
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function Escolha({ proposta }: { proposta: PropostaDaInstituicao }) {
  const soRetirada = proposta.semEntrega === 'dados'
  const cotacao = useCotacao(proposta.id, !soRetirada)
  const retirada = useEscolherRetirada()
  const conectado = useConectado()
  const [pedindo, setPedindo] = useState<Extract<CotacaoDaProposta, { disponivel: true }>>()
  const [vencida, setVencida] = useState<string>()
  const [confirmandoRetirada, setConfirmandoRetirada] = useState(false)

  const disponivel = cotacao.data?.disponivel ? cotacao.data : undefined
  const motivo = soRetirada ? 'dados' : cotacao.data?.disponivel === false && cotacao.data.motivo

  return (
    <section aria-labelledby="como-chega" className="space-y-3">
      <h2 id="como-chega" className="font-semibold">
        Como a doação chega?
      </h2>
      {motivo && <Aviso>{MOTIVOS[motivo]}</Aviso>}
      {vencida && <Recusa>{vencida}</Recusa>}
      {!soRetirada && cotacao.isPending && <Carregando />}
      {cotacao.isError && (
        <div className="space-y-2">
          <Recusa>{MENSAGEM_DE_COTACAO_INDISPONIVEL}</Recusa>
          <Button size="sm" variant="outline" onClick={() => void cotacao.refetch()}>
            Tentar de novo
          </Button>
        </div>
      )}
      {disponivel && (
        <p className="text-sm">
          {VEICULOS[disponivel.veiculo]} · {emReais(disponivel.valorEmCentavos)} · cerca de{' '}
          {disponivel.prazoEmMinutos} min
        </p>
      )}
      {retirada.isError && <Recusa>{mensagemDoErro(retirada.error)}</Recusa>}
      <div className="flex flex-wrap gap-2">
        {disponivel && (
          <Button
            disabled={!conectado}
            onClick={() => {
              setVencida(undefined)
              setPedindo(disponivel)
            }}
          >
            Pedir entrega
          </Button>
        )}
        <Button
          variant={disponivel ? 'outline' : 'default'}
          disabled={!conectado || retirada.isPending}
          onClick={() => setConfirmandoRetirada(true)}
        >
          Vou buscar (retirada)
        </Button>
      </div>
      {pedindo && (
        <PedidoDaEntrega
          id={proposta.id}
          cotacao={pedindo}
          aoFechar={() => setPedindo(undefined)}
          aoVencer={(mensagem) => {
            setPedindo(undefined)
            setVencida(mensagem)
            void cotacao.refetch()
          }}
        />
      )}
      <Dialog
        open={confirmandoRetirada}
        onOpenChange={(aberto) => {
          if (!aberto && !retirada.isPending) setConfirmandoRetirada(false)
        }}
      >
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Buscar a doação?</DialogTitle>
            <DialogDescription>
              A instituição vai buscar a doação no doador. A entrega não será pedida.
            </DialogDescription>
          </DialogHeader>
          {retirada.isError && <Recusa>{mensagemDoErro(retirada.error)}</Recusa>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmandoRetirada(false)}>
              Voltar
            </Button>
            <Button
              type="button"
              disabled={retirada.isPending}
              onClick={() =>
                retirada.mutate(proposta.id, {
                  onSuccess: () => setConfirmandoRetirada(false),
                })
              }
            >
              Vou buscar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

const formularioDoPedido = pedidoDeEntregaDaProposta.pick({ telefone: true })

function PedidoDaEntrega({
  id,
  cotacao,
  aoFechar,
  aoVencer,
}: {
  id: string
  cotacao: Extract<CotacaoDaProposta, { disponivel: true }>
  aoFechar: () => void
  aoVencer: (mensagem: string) => void
}) {
  const pedir = usePedirEntrega()
  const conectado = useConectado()
  const formulario = useForm<
    z.input<typeof formularioDoPedido>,
    unknown,
    z.output<typeof formularioDoPedido>
  >({
    resolver: zodResolver(formularioDoPedido),
    defaultValues: { telefone: '' },
  })

  function confirmar({ telefone }: z.output<typeof formularioDoPedido>) {
    pedir.mutate(
      { id, cotacao: cotacao.cotacao, telefone },
      {
        onSuccess: aoFechar,
        onError: (erro) => {
          // A cotação venceu: a tela mostra a nova, para a instituição confirmar o valor (CA-8)
          if (erro instanceof ErroDaApi && erro.status === 409) aoVencer(mensagemDoErro(erro))
        },
      },
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto && !pedir.isPending) aoFechar()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pedir a entrega?</DialogTitle>
          <DialogDescription>{valorSimulado(cotacao.valorEmCentavos)}</DialogDescription>
        </DialogHeader>
        <Form {...formulario}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(evento) => void formulario.handleSubmit(confirmar)(evento)}
          >
            <CampoDeTexto
              control={formulario.control}
              nome="telefone"
              rotulo="Telefone de quem recebe"
            />
            {pedir.isError && <Recusa>{mensagemDoErro(pedir.error)}</Recusa>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={aoFechar}>
                Voltar
              </Button>
              <Button type="submit" disabled={pedir.isPending || !conectado}>
                Confirmar entrega
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
