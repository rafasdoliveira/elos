import {
  MENSAGEM_DE_CADASTRO_JA_ANALISADO,
  NATUREZAS_JURIDICAS_ACEITAS,
  naturezaAceita,
  recusaDeCadastro,
  type DetalheDoCadastro,
  type RecusaDeCadastro,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'

import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { ErroDaApi, mensagemDoErro } from '@/compartilhado/api'
import { dataEHoraEmFortaleza, horaEmFortaleza } from '@/compartilhado/horario'
import { Alerta, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Textarea } from '@/components/ui/textarea'
import { ROTULOS_DAS_FRENTES } from '@/modulos/instituicoes'

import { useAprovar, useCadastro, useRecusar } from './consultas'
import { cnpjComMascara } from '@/compartilhado/documentos'
import type { EstadoDaFila } from './PaginaFila'

// "3999 · Associação Privada"; um código fora da tabela aparece sozinho (SPEC-005, CA-4)
function naturezaComNome(codigo: string | null): string {
  if (!codigo) return '—'
  return naturezaAceita(codigo) ? `${codigo} · ${NATUREZAS_JURIDICAS_ACEITAS[codigo]}` : codigo
}

// Telas 4.1 (conferência) e 4.4 (diálogo "Recusar cadastro") da SPEC-003; a 4.5, com os dados da
// instituição, da SPEC-005
export function PaginaDoCadastro() {
  const id = useParams().id ?? ''
  const cadastro = useCadastro(id)

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Conferir cadastro</h1>
        <LinkDeTexto to="/admin" className="text-sm">
          Voltar para a fila
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-4">
        {cadastro.isPending && <Carregando />}
        {cadastro.isError && <Recusa>{mensagemDoErro(cadastro.error)}</Recusa>}
        {cadastro.isSuccess && <Conferencia cadastro={cadastro.data} />}
      </ConteudoDaPagina>
    </Pagina>
  )
}

function Conferencia({ cadastro }: { cadastro: DetalheDoCadastro }) {
  const navegar = useNavigate()
  const aprovar = useAprovar(cadastro.id)
  const recusar = useRecusar(cadastro.id)
  const [recusando, setRecusando] = useState(false)
  const [aprovando, setAprovando] = useState(false)
  const pendente = cadastro.consulta === 'pendente'

  // Decidido aqui ou por outro admin antes (CA-16), o cadastro sai da fila: volta para ela
  function voltarParaAFila(estado: EstadoDaFila) {
    void navegar('/admin', { replace: true, state: estado })
  }

  function aoFalhar(erro: unknown) {
    if (erro instanceof ErroDaApi && erro.message === MENSAGEM_DE_CADASTRO_JA_ANALISADO) {
      voltarParaAFila({ recusa: erro.message })
    }
  }

  const instituicao = cadastro.tipo === 'instituicao'
  const dados: [string, string][] = [
    ['Tipo', instituicao ? 'Instituição' : 'Doador'],
    ...(cadastro.frente
      ? [['Frente', ROTULOS_DAS_FRENTES[cadastro.frente]] as [string, string]]
      : []),
    ['Razão social', cadastro.razaoSocial],
    ['CNPJ', cnpjComMascara(cadastro.cnpj)],
    ['Endereço', cadastro.endereco],
    ['CEP', cadastro.cep ?? '—'],
    ['Responsável', cadastro.responsavel],
    ['E-mail de acesso', cadastro.email],
    ['Situação cadastral na Receita Federal', cadastro.situacaoCadastral ?? '—'],
    instituicao
      ? ['Natureza jurídica', naturezaComNome(cadastro.codigoNaturezaJuridica)]
      : ['Natureza jurídica (código)', cadastro.codigoNaturezaJuridica ?? '—'],
    ['Data da consulta', cadastro.consultadoEm ? dataEHoraEmFortaleza(cadastro.consultadoEm) : '—'],
    // Só a instituição da saúde tem o responsável técnico (SPEC-005, CA-4 e CA-5)
    ...(cadastro.frente === 'saude'
      ? ([
          ['Responsável técnico', cadastro.responsavelTecnico ?? '—'],
          ['Registro no conselho', cadastro.registroNoConselho ?? '—'],
        ] as [string, string][])
      : []),
  ]

  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2">
        {dados.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-muted-foreground text-sm">{rotulo}</dt>
            <dd className="break-words">{valor}</dd>
          </div>
        ))}
      </dl>
      {cadastro.frente === 'saude' && (
        <Alerta tom="atencao">
          Confira o registro no conselho antes de aprovar: a instituição só recebe medicamentos com
          o responsável técnico conferido.
        </Alerta>
      )}
      {pendente && cadastro.proximaTentativa && (
        <p className="text-sm">
          {`Consulta do CNPJ pendente. Nova tentativa às ${horaEmFortaleza(cadastro.proximaTentativa)}.`}
        </p>
      )}
      {aprovar.isError && <Recusa>{mensagemDoErro(aprovar.error)}</Recusa>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pendente || aprovar.isPending} onClick={() => setAprovando(true)}>
          Aprovar
        </Button>
        <Button variant="outline" onClick={() => setRecusando(true)}>
          Recusar
        </Button>
      </div>
      <Dialog
        open={aprovando}
        onOpenChange={(aberto) => {
          if (!aberto && !aprovar.isPending) setAprovando(false)
        }}
      >
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Aprovar cadastro?</DialogTitle>
            <DialogDescription>
              A organização passa a usar o Elos. A decisão não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          {aprovar.isError && <Recusa>{mensagemDoErro(aprovar.error)}</Recusa>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAprovando(false)}>
              Voltar
            </Button>
            <Button
              type="button"
              disabled={aprovar.isPending}
              onClick={() =>
                aprovar.mutate(undefined, {
                  onSuccess: () => voltarParaAFila({ aviso: 'Cadastro aprovado.' }),
                  onError: aoFalhar,
                })
              }
            >
              Aprovar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DialogoDeRecusa
        aberto={recusando}
        aoFechar={() => setRecusando(false)}
        enviando={recusar.isPending}
        erro={recusar.isError ? mensagemDoErro(recusar.error) : undefined}
        aoConfirmar={(recusa) =>
          recusar.mutate(recusa, {
            onSuccess: () => voltarParaAFila({ aviso: 'Cadastro recusado.' }),
            onError: aoFalhar,
          })
        }
      />
    </>
  )
}

function DialogoDeRecusa({
  aberto,
  aoFechar,
  enviando,
  erro,
  aoConfirmar,
}: {
  aberto: boolean
  aoFechar: () => void
  enviando: boolean
  erro?: string
  aoConfirmar: (recusa: RecusaDeCadastro) => void
}) {
  const formulario = useForm<RecusaDeCadastro>({
    resolver: zodResolver(recusaDeCadastro),
    defaultValues: { motivo: '' },
  })

  return (
    <Dialog open={aberto} onOpenChange={(abrir) => !abrir && aoFechar()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Recusar cadastro</DialogTitle>
        </DialogHeader>
        <Form {...formulario}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(evento) => void formulario.handleSubmit(aoConfirmar)(evento)}
          >
            <FormField
              control={formulario.control}
              name="motivo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo da recusa</FormLabel>
                  <FormControl>
                    <Textarea rows={4} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {erro && <Recusa>{erro}</Recusa>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={aoFechar}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={enviando}>
                Confirmar recusa
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
