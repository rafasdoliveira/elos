import {
  MENSAGEM_DE_CADASTRO_JA_ANALISADO,
  recusaDeCadastro,
  type DetalheDoCadastro,
  type RecusaDeCadastro,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'

import { ErroDaApi, mensagemDoErro } from '@/compartilhado/api'
import { dataEHoraEmFortaleza, horaEmFortaleza } from '@/compartilhado/horario'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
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

import { useAprovar, useCadastro, useRecusar } from './consultas'
import { cnpjComMascara } from './formato'
import type { EstadoDaFila } from './PaginaFila'

// Telas 4.1 (conferência) e 4.4 (diálogo "Recusar cadastro") da SPEC-003
export function PaginaDoCadastro() {
  const id = useParams().id ?? ''
  const cadastro = useCadastro(id)

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader>
        <Link to="/admin" className="text-sm underline underline-offset-4">
          Voltar para a fila
        </Link>
        <h1 className="text-2xl leading-none font-semibold">Conferir cadastro</h1>
      </CardHeader>
      <CardContent className="space-y-4">
        {cadastro.isPending && <Carregando />}
        {cadastro.isError && <Recusa>{mensagemDoErro(cadastro.error)}</Recusa>}
        {cadastro.isSuccess && <Conferencia cadastro={cadastro.data} />}
      </CardContent>
    </Card>
  )
}

function Conferencia({ cadastro }: { cadastro: DetalheDoCadastro }) {
  const navegar = useNavigate()
  const aprovar = useAprovar(cadastro.id)
  const recusar = useRecusar(cadastro.id)
  const [recusando, setRecusando] = useState(false)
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

  const dados: [string, string][] = [
    ['Razão social', cadastro.razaoSocial],
    ['CNPJ', cnpjComMascara(cadastro.cnpj)],
    ['Endereço', cadastro.endereco],
    ['CEP', cadastro.cep ?? '—'],
    ['Responsável', cadastro.responsavel],
    ['E-mail de acesso', cadastro.email],
    ['Situação cadastral na Receita Federal', cadastro.situacaoCadastral ?? '—'],
    ['Natureza jurídica (código)', cadastro.codigoNaturezaJuridica ?? '—'],
    ['Data da consulta', cadastro.consultadoEm ? dataEHoraEmFortaleza(cadastro.consultadoEm) : '—'],
  ]

  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2">
        {dados.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-muted-foreground text-sm">{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      {pendente && cadastro.proximaTentativa && (
        <p className="text-sm">
          {`Consulta do CNPJ pendente. Nova tentativa às ${horaEmFortaleza(cadastro.proximaTentativa)}.`}
        </p>
      )}
      {aprovar.isError && <Recusa>{mensagemDoErro(aprovar.error)}</Recusa>}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pendente || aprovar.isPending}
          onClick={() =>
            aprovar.mutate(undefined, {
              onSuccess: () => voltarParaAFila({ aviso: 'Cadastro aprovado.' }),
              onError: aoFalhar,
            })
          }
        >
          Aprovar
        </Button>
        <Button variant="outline" onClick={() => setRecusando(true)}>
          Recusar
        </Button>
      </div>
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
