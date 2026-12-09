import { aceiteDoConvite, MENSAGEM_DE_CONVITE_INVALIDO } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { Moldura, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import type { EstadoDoEntrar } from '@/modulos/auth'

import { useAceitarConvite } from './consultas'

// A confirmação só existe na tela: a api recebe a senha uma vez, com a regra do contrato (CA-8)
const formularioDoConvite = aceiteDoConvite
  .pick({ senha: true })
  .extend({ confirmacao: z.string() })
  .refine((dados) => dados.senha === dados.confirmacao, {
    path: ['confirmacao'],
    error: 'As senhas não conferem.',
  })

type FormularioDoConvite = z.infer<typeof formularioDoConvite>

// "Definir senha" do convite (SPEC-009, CA-6 a CA-9 e CA-18)
export function PaginaConvite() {
  const lido = aceiteDoConvite.shape.token.safeParse(useSearchParams()[0].get('token'))
  const aceitar = useAceitarConvite()
  const navegar = useNavigate()
  const formulario = useForm<FormularioDoConvite>({
    resolver: zodResolver(formularioDoConvite),
    defaultValues: { senha: '', confirmacao: '' },
  })

  // Sem token no endereço, o link não serve: a tela diz isso sem chamar a api (CA-7)
  if (!lido.success) {
    return (
      <Moldura titulo="Definir senha">
        <Recusa>{MENSAGEM_DE_CONVITE_INVALIDO}</Recusa>
      </Moldura>
    )
  }
  const token = lido.data

  function enviar({ senha }: FormularioDoConvite) {
    const aviso: EstadoDoEntrar = { aviso: 'Acesso criado. Entre com o seu e-mail e a senha.' }
    aceitar.mutate(
      { token, senha },
      { onSuccess: () => void navegar('/entrar', { replace: true, state: aviso }) },
    )
  }

  return (
    <Moldura titulo="Definir senha" descricao="A senha precisa ter pelo menos 10 caracteres.">
      <Form {...formulario}>
        <form className="space-y-4" noValidate onSubmit={formulario.handleSubmit(enviar)}>
          <CampoDeTexto
            control={formulario.control}
            nome="senha"
            rotulo="Senha"
            tipo="password"
            autoComplete="new-password"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="confirmacao"
            rotulo="Confirme a senha"
            tipo="password"
            autoComplete="new-password"
          />
          {aceitar.isError && <Recusa>{mensagemDoErro(aceitar.error)}</Recusa>}
          <Button type="submit" className="w-full" disabled={aceitar.isPending}>
            Criar acesso
          </Button>
        </form>
      </Form>
    </Moldura>
  )
}
