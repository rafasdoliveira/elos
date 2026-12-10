import { Plus } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { corpoDaRetirada, type CorpoDaRetirada, type OfertaDoDoador } from '@elos/contratos'
import { useForm } from 'react-hook-form'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { useConectado, useGuardadoSemConexao } from '@/compartilhado/guardados'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import {
  AvisoSemConexao,
  PrecisaDeConexao,
  SemDadosGuardados,
} from '@/compartilhado/paginas/SemConexao'
import { Button } from '@/components/ui/button'
import {
  CabecalhoDaPagina,
  ConteudoDaPagina,
  DescricaoDaPagina,
  Pagina,
  Secao,
} from '@/compartilhado/paginas/Pagina'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'
import { ImpactoDoElos, NossoImpacto } from '@/modulos/impacto'

import { useCancelarOferta, useConfirmarRetirada, useOfertas } from './consultas'
import {
  DESTINO_ANONIMO,
  ROTULOS_DAS_SITUACOES,
  ROTULOS_DOS_MODOS,
  dataDaValidade,
  itensPorExtenso,
  temDestino,
} from './formato'

// O aviso da oferta publicada chega no state da navegação
export type EstadoDoPainel = { aviso?: string } | null

// Telas 3.1 e 5.6: painel do doador com "Minhas ofertas" (SPEC-007 e SPEC-008) e os cartões de impacto
// (SPEC-014 e SPEC-015)
export function PainelDoDoador() {
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico: senão volta ao recarregar a página ou voltar e avançar
  const [estado] = useState(() => location.state as EstadoDoPainel)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])
  const ofertas = useOfertas()
  // Sem conexão, a última lista guardada, com a hora (SPEC-018, CA-4)
  const semConexao = useGuardadoSemConexao('ofertas', ofertas)
  const lista = semConexao ? semConexao.dados : ofertas.data
  const cancelar = useCancelarOferta()
  const [cancelando, setCancelando] = useState<OfertaDoDoador>()
  const [cancelada, setCancelada] = useState(false)
  const [retirando, setRetirando] = useState<OfertaDoDoador>()
  const [retirada, setRetirada] = useState(false)

  // O diálogo fica aberto até a resposta: com o botão desabilitado, não sai um segundo pedido
  function confirmarCancelamento(oferta: OfertaDoDoador) {
    setCancelada(false)
    cancelar.mutate(oferta.id, {
      onSuccess: () => setCancelada(true),
      onSettled: () => setCancelando(undefined),
    })
  }

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Painel do doador</h1>
          <DescricaoDaPagina>
            Publique o que tem para doar; a plataforma conecta cada oferta a uma instituição, sem
            revelar quem é.
          </DescricaoDaPagina>
        </div>
        <Button asChild>
          <Link to="/doador/ofertas/nova">
            <Plus aria-hidden />
            Nova oferta
          </Link>
        </Button>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {estado?.aviso && <Aviso>{estado.aviso}</Aviso>}
        {cancelada && <Aviso>Oferta cancelada.</Aviso>}
        {retirada && <Aviso>Retirada confirmada. Obrigado pela doação!</Aviso>}
        {cancelar.isError && <Recusa>{mensagemDoErro(cancelar.error)}</Recusa>}
        <Secao>
          <NossoImpacto />
        </Secao>

        <Secao aria-labelledby="minhas-ofertas">
          <h2 id="minhas-ofertas" className="text-lg font-semibold">
            Minhas ofertas
          </h2>
          {semConexao?.em && <AvisoSemConexao em={semConexao.em} />}
          {semConexao && !semConexao.em && <SemDadosGuardados />}
          {!semConexao && ofertas.isPending && <Carregando />}
          {!semConexao && ofertas.isError && <Recusa>{mensagemDoErro(ofertas.error)}</Recusa>}
          {lista?.length === 0 && (
            <p className="text-muted-foreground text-sm">Você ainda não publicou ofertas.</p>
          )}
          {lista && lista.length > 0 && (
            <ul className="divide-y">
              {lista.map((oferta) => (
                <LinhaDaOferta
                  key={oferta.id}
                  oferta={oferta}
                  aoCancelar={setCancelando}
                  aoRetirar={(escolhida) => {
                    setRetirada(false)
                    setRetirando(escolhida)
                  }}
                />
              ))}
            </ul>
          )}
        </Secao>
        <Secao>
          <ImpactoDoElos />
        </Secao>
      </ConteudoDaPagina>

      <Dialog
        open={cancelando !== undefined}
        onOpenChange={(aberto) => {
          if (!aberto && !cancelar.isPending) setCancelando(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar oferta</DialogTitle>
            <DialogDescription>
              {cancelando &&
                `A oferta de ${cancelando.produto} deixa de ser oferecida às instituições.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={cancelar.isPending}
              onClick={() => setCancelando(undefined)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={cancelar.isPending}
              onClick={() => cancelando && confirmarCancelamento(cancelando)}
            >
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {retirando && (
        <DialogoDaRetirada
          oferta={retirando}
          aoFechar={() => setRetirando(undefined)}
          aoConfirmar={() => {
            setRetirando(undefined)
            setRetirada(true)
          }}
        />
      )}
    </Pagina>
  )
}

// O código errado fica no campo, com o diálogo aberto (SPEC-012, CA-6 a CA-8)
function DialogoDaRetirada({
  oferta,
  aoFechar,
  aoConfirmar,
}: {
  oferta: OfertaDoDoador
  aoFechar: () => void
  aoConfirmar: () => void
}) {
  const confirmar = useConfirmarRetirada()
  const conectado = useConectado()
  const formulario = useForm<CorpoDaRetirada>({
    resolver: zodResolver(corpoDaRetirada),
    defaultValues: { codigo: '' },
  })

  function enviar({ codigo }: CorpoDaRetirada) {
    confirmar.mutate(
      { id: oferta.id, codigo },
      {
        onSuccess: aoConfirmar,
        onError: (erro) => formulario.setError('codigo', { message: mensagemDoErro(erro) }),
      },
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto && !confirmar.isPending) aoFechar()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar retirada</DialogTitle>
          <DialogDescription>
            Digite o código que a instituição mostrar ao buscar {oferta.produto}.
          </DialogDescription>
        </DialogHeader>
        <Form {...formulario}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(evento) => void formulario.handleSubmit(enviar)(evento)}
          >
            <CampoDeTexto control={formulario.control} nome="codigo" rotulo="Código de retirada" />
            <PrecisaDeConexao />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={confirmar.isPending}
                onClick={aoFechar}
              >
                Voltar
              </Button>
              <Button type="submit" disabled={confirmar.isPending || !conectado}>
                Confirmar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function LinhaDaOferta({
  oferta,
  aoCancelar,
  aoRetirar,
}: {
  oferta: OfertaDoDoador
  aoCancelar: (oferta: OfertaDoDoador) => void
  aoRetirar: (oferta: OfertaDoDoador) => void
}) {
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium break-words">{oferta.produto}</span>
        <span className="text-sm font-medium">{ROTULOS_DAS_SITUACOES[oferta.situacao]}</span>
      </div>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span>{ROTULOS_DAS_CATEGORIAS[oferta.categoria]}</span>
        <span>Validade {dataDaValidade(oferta.validade)}</span>
        <span>{itensPorExtenso(oferta.itens)}</span>
        <span>{ROTULOS_DOS_MODOS[oferta.modo]}</span>
      </div>
      {temDestino(oferta.situacao) && (
        <p className="text-muted-foreground text-sm break-words">{DESTINO_ANONIMO}</p>
      )}
      {oferta.situacao === 'disponivel' && (
        <div>
          <Button variant="outline" size="sm" onClick={() => aoCancelar(oferta)}>
            Cancelar oferta
          </Button>
        </div>
      )}
      {oferta.situacao === 'conectada' && oferta.codigoDaEntrega && (
        // Na entrega não há código de retirada nem conversa: o doador entrega ao entregador (SPEC-019)
        <p className="text-sm">
          Entrega {oferta.codigoDaEntrega}: entregue ao entregador com este código.
        </p>
      )}
      {oferta.situacao === 'conectada' && !oferta.codigoDaEntrega && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => aoRetirar(oferta)}>
            Confirmar retirada
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to={`/doador/ofertas/${oferta.id}/retirada`}>Combinar a retirada</Link>
          </Button>
        </div>
      )}
    </li>
  )
}
