import { pedidoDeLink, type PedidoDeLink } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'

import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { useReenviarConfirmacao } from './consultas'
import { Aviso, Recusa } from '@/compartilhado/paginas/Moldura'

export const MENSAGEM_DO_REENVIO =
  'Se este e-mail tiver um cadastro esperando confirmação, enviamos um novo link. Ele vale por 24 horas.'

export function FormularioDeReenvio() {
  const reenviar = useReenviarConfirmacao()
  const formulario = useForm<z.input<typeof pedidoDeLink>, unknown, PedidoDeLink>({
    resolver: zodResolver(pedidoDeLink),
    defaultValues: { email: '' },
  })

  if (reenviar.isSuccess) return <Aviso>{MENSAGEM_DO_REENVIO}</Aviso>

  return (
    <Form {...formulario}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={formulario.handleSubmit(({ email }) => reenviar.mutate(email))}
      >
        <CampoDeTexto control={formulario.control} nome="email" rotulo="E-mail" tipo="email" />
        {reenviar.isError && <Recusa>{mensagemDoErro(reenviar.error)}</Recusa>}
        <Button type="submit" className="w-full" disabled={reenviar.isPending}>
          Reenviar link
        </Button>
      </form>
    </Form>
  )
}
