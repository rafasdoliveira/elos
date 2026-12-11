import { entrada, MENSAGEM_DE_EMAIL_NAO_CONFIRMADO, type Entrada } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import type { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'

import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { useEntrar, useReenviarConfirmacao, useSessao } from './consultas'
import { MENSAGEM_DO_REENVIO } from './FormularioDeReenvio'
import { ConviteDeInstalacao } from '@/compartilhado/paginas/ConviteDeInstalacao'
import { Aviso, Carregando, Moldura, Recusa } from '@/compartilhado/paginas/Moldura'
import { VersaoDoSistema } from '@/modulos/saude'
import { painelDoPerfil, type EstadoDoEntrar } from './sessao'

// Tela 1.1 (SPEC-002, CA-1 a CA-9)
export function PaginaEntrar() {
  const sessao = useSessao()
  const entrar = useEntrar()
  const reenviar = useReenviarConfirmacao()
  const navegar = useNavigate()
  const aviso = (useLocation().state as EstadoDoEntrar)?.aviso
  const formulario = useForm<z.input<typeof entrada>, unknown, Entrada>({
    resolver: zodResolver(entrada),
    defaultValues: { email: '', senha: '' },
  })

  if (sessao.isPending) return <Carregando />
  if (sessao.isSuccess) return <Navigate to={painelDoPerfil(sessao.data.perfil)} replace />

  const recusa = entrar.isError ? mensagemDoErro(entrar.error) : undefined

  function enviar(dados: Entrada) {
    reenviar.reset()
    entrar.mutate(dados, {
      onSuccess: ({ perfil }) => void navegar(painelDoPerfil(perfil), { replace: true }),
    })
  }

  return (
    <Moldura titulo="Entrar" descricao="Use o e-mail e a senha de acesso da sua organização.">
      {aviso && <Aviso tom="sucesso">{aviso}</Aviso>}
      <Form {...formulario}>
        <form className="space-y-4" noValidate onSubmit={formulario.handleSubmit(enviar)}>
          <CampoDeTexto
            control={formulario.control}
            nome="email"
            rotulo="E-mail"
            tipo="email"
            autoComplete="email"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="senha"
            rotulo="Senha"
            tipo="password"
            autoComplete="current-password"
          />
          {recusa && <Recusa>{recusa}</Recusa>}
          {recusa === MENSAGEM_DE_EMAIL_NAO_CONFIRMADO &&
            (reenviar.isSuccess ? (
              <Aviso>{MENSAGEM_DO_REENVIO}</Aviso>
            ) : reenviar.isError ? (
              <Recusa>{mensagemDoErro(reenviar.error)}</Recusa>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={reenviar.isPending}
                onClick={() => reenviar.mutate(formulario.getValues('email'))}
              >
                Reenviar link
              </Button>
            ))}
          <Button type="submit" className="w-full" disabled={entrar.isPending}>
            Entrar
          </Button>
        </form>
      </Form>
      <Link to="/recuperar-senha" className="block text-sm underline underline-offset-4">
        Esqueci minha senha
      </Link>
      <Link to="/cadastro" className="block text-sm underline underline-offset-4">
        Cadastre sua organização
      </Link>
      <ConviteDeInstalacao />
      <VersaoDoSistema />
    </Moldura>
  )
}
