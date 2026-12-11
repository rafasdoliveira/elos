import { conviteDeAdmin, type Administrador, type SituacaoDoAdministrador } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'

import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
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

import { useAdministradores, useConvidarAdmin, useDesativarAdmin } from './consultas'

const ROTULOS_DAS_SITUACOES: Record<SituacaoDoAdministrador, string> = {
  ativo: 'Ativo',
  desativado: 'Desativado',
  'convite-pendente': 'Convite pendente',
}

// "Administradores" (SPEC-009, CA-1 a CA-5, CA-10, CA-11 e CA-14)
export function PaginaAdministradores() {
  const desativar = useDesativarAdmin()
  const [desativando, setDesativando] = useState<Administrador>()

  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Administradores</h1>
        <LinkDeTexto to="/admin" className="text-sm">
          Voltar às aprovações
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-6">
        <FormularioDoConvite />
        {desativar.isError && <Recusa>{mensagemDoErro(desativar.error)}</Recusa>}
        <Lista aoDesativar={setDesativando} />
      </ConteudoDaPagina>

      <Dialog
        open={desativando !== undefined}
        onOpenChange={(aberto) => {
          if (!aberto && !desativar.isPending) setDesativando(undefined)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desativar o administrador?</DialogTitle>
            <DialogDescription>
              {desativando && `${desativando.email} deixa de entrar no Elos.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={desativar.isPending}
              onClick={() => setDesativando(undefined)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={desativar.isPending}
              onClick={() =>
                desativando &&
                desativar.mutate(desativando.id, { onSettled: () => setDesativando(undefined) })
              }
            >
              Desativar administrador
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Pagina>
  )
}

type Convite = z.infer<typeof conviteDeAdmin>

function FormularioDoConvite() {
  const convidar = useConvidarAdmin()
  const [enviado, setEnviado] = useState(false)
  const formulario = useForm<z.input<typeof conviteDeAdmin>, unknown, Convite>({
    resolver: zodResolver(conviteDeAdmin),
    defaultValues: { email: '' },
  })

  return (
    <Form {...formulario}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(evento) =>
          void formulario.handleSubmit((dados) => {
            setEnviado(false)
            convidar.mutate(dados, {
              onSuccess: () => {
                setEnviado(true)
                formulario.reset()
              },
            })
          })(evento)
        }
      >
        <CampoDeTexto
          control={formulario.control}
          nome="email"
          rotulo="E-mail"
          tipo="email"
          autoComplete="off"
        />
        {enviado && <Aviso tom="sucesso">Convite enviado.</Aviso>}
        {convidar.isError && <Recusa>{mensagemDoErro(convidar.error)}</Recusa>}
        <Button type="submit" disabled={convidar.isPending}>
          Enviar convite
        </Button>
      </form>
    </Form>
  )
}

function Lista({ aoDesativar }: { aoDesativar: (administrador: Administrador) => void }) {
  const lista = useAdministradores()
  if (lista.isPending) return <Carregando />
  if (lista.isError)
    return <Recusa aoTentar={() => void lista.refetch()}>{mensagemDoErro(lista.error)}</Recusa>
  return (
    <ul className="divide-y">
      {lista.data.map((administrador) => (
        <li
          key={administrador.id}
          className="flex flex-wrap items-center justify-between gap-2 py-3"
        >
          <span className="font-medium break-all">
            {administrador.voce ? `${administrador.email} (você)` : administrador.email}
          </span>
          <span className="flex items-center gap-3">
            <span className="text-muted-foreground text-sm">
              {ROTULOS_DAS_SITUACOES[administrador.situacao]}
            </span>
            {/* A api recusa do mesmo jeito a própria conta (CA-14) */}
            {administrador.situacao === 'ativo' && !administrador.voce && (
              <Button variant="outline" size="sm" onClick={() => aoDesativar(administrador)}>
                Desativar
              </Button>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}
