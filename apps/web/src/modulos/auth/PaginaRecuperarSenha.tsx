import { pedidoDeLink, type PedidoDeLink } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'

import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { useRecuperarSenha } from './consultas'
import { Aviso, Moldura, Recusa } from '@/compartilhado/paginas/Moldura'

// Tela 1.6 (SPEC-002, CA-19 e CA-24): a mensagem não diz se o e-mail tem conta (ADR-012)
export function PaginaRecuperarSenha() {
  const recuperar = useRecuperarSenha()
  const formulario = useForm<z.input<typeof pedidoDeLink>, unknown, PedidoDeLink>({
    resolver: zodResolver(pedidoDeLink),
    defaultValues: { email: '' },
  })

  return (
    <Moldura
      titulo="Recuperar senha"
      descricao="Informe o e-mail de acesso. Enviamos um link para criar uma nova senha."
    >
      {recuperar.isSuccess ? (
        <Aviso>
          Se este e-mail tiver conta no Elos, enviamos um link para criar uma nova senha. O link
          vale por 1 hora.
        </Aviso>
      ) : (
        <Form {...formulario}>
          <form
            className="space-y-4"
            noValidate
            onSubmit={formulario.handleSubmit(({ email }) => recuperar.mutate(email))}
          >
            <CampoDeTexto
              control={formulario.control}
              nome="email"
              rotulo="E-mail"
              tipo="email"
              autoComplete="email"
            />
            {recuperar.isError && <Recusa>{mensagemDoErro(recuperar.error)}</Recusa>}
            <Button type="submit" className="w-full" disabled={recuperar.isPending}>
              Enviar link
            </Button>
          </form>
        </Form>
      )}
      <LinkDeTexto to="/entrar" className="text-sm">
        Voltar para entrar
      </LinkDeTexto>
    </Moldura>
  )
}
