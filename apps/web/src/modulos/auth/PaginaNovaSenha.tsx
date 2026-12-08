import { novaSenha } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'

import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { useDefinirNovaSenha } from './consultas'
import { Moldura, Recusa } from '@/compartilhado/paginas/Moldura'
import { type EstadoDoEntrar } from './sessao'

// A confirmação só existe na tela: a api recebe a senha uma vez, com a regra do contrato
const formularioDeNovaSenha = novaSenha
  .pick({ senha: true })
  .extend({ confirmacao: z.string() })
  .refine((dados) => dados.senha === dados.confirmacao, {
    path: ['confirmacao'],
    error: 'As senhas não são iguais.',
  })

type FormularioDeNovaSenha = z.infer<typeof formularioDeNovaSenha>

// Tela 1.7 (SPEC-002, CA-20 a CA-22)
export function PaginaNovaSenha() {
  const lido = novaSenha.shape.token.safeParse(useSearchParams()[0].get('token'))
  const definir = useDefinirNovaSenha()
  const navegar = useNavigate()
  const formulario = useForm<FormularioDeNovaSenha>({
    resolver: zodResolver(formularioDeNovaSenha),
    defaultValues: { senha: '', confirmacao: '' },
  })

  // Sem token válido no endereço, o link não serve: a tela diz isso sem chamar a api (CA-21)
  if (!lido.success) {
    return (
      <Moldura titulo="Definir nova senha">
        <LinkInvalido />
      </Moldura>
    )
  }
  const token = lido.data

  function enviar({ senha }: FormularioDeNovaSenha) {
    const aviso: EstadoDoEntrar = { aviso: 'Senha alterada. Entre com a nova senha.' }
    definir.mutate(
      { token, senha },
      { onSuccess: () => void navegar('/entrar', { replace: true, state: aviso }) },
    )
  }

  return (
    <Moldura titulo="Definir nova senha" descricao="A senha precisa ter pelo menos 10 caracteres.">
      <Form {...formulario}>
        <form className="space-y-4" noValidate onSubmit={formulario.handleSubmit(enviar)}>
          <CampoDeTexto
            control={formulario.control}
            nome="senha"
            rotulo="Nova senha"
            tipo="password"
            autoComplete="new-password"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="confirmacao"
            rotulo="Confirme a nova senha"
            tipo="password"
            autoComplete="new-password"
          />
          {definir.isError && <LinkInvalido mensagem={mensagemDoErro(definir.error)} />}
          <Button type="submit" className="w-full" disabled={definir.isPending}>
            Salvar nova senha
          </Button>
        </form>
      </Form>
    </Moldura>
  )
}

function LinkInvalido({ mensagem = 'Este link expirou ou já foi usado. Peça um novo.' }) {
  return (
    <>
      <Recusa>{mensagem}</Recusa>
      <Link to="/recuperar-senha" className="block text-sm underline underline-offset-4">
        Recuperar senha
      </Link>
    </>
  )
}
