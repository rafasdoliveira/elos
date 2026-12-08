import { confirmacaoDeEmail } from '@elos/contratos'
import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useConfirmarEmail } from './consultas'
import { FormularioDeReenvio } from './FormularioDeReenvio'
import { mensagemDoErro } from '@/compartilhado/api'
import { Carregando, Moldura, Recusa } from '@/compartilhado/paginas/Moldura'

const LINK_INVALIDO = 'Este link expirou ou já foi usado.'

// Tela 1.5 (SPEC-002, CA-16 a CA-18)
export function PaginaConfirmarEmail() {
  const lido = confirmacaoDeEmail.shape.token.safeParse(useSearchParams()[0].get('token'))
  // Token fora do formato não vai à api: a resposta seria o genérico "Dados inválidos."
  const token = lido.success ? lido.data : ''
  const confirmar = useConfirmarEmail()
  // O StrictMode roda o efeito duas vezes no desenvolvimento; o segundo envio acharia o link usado
  const enviado = useRef(false)

  useEffect(() => {
    if (token === '' || enviado.current) return
    enviado.current = true
    confirmar.mutate(token)
  }, [token, confirmar])

  if (confirmar.isSuccess) {
    return (
      <Moldura titulo="E-mail confirmado.">
        <p className="text-sm">
          Seu cadastro segue para a análise da equipe do Elos. Você recebe a resposta por e-mail.
        </p>
        <Link to="/entrar" className="block text-sm underline underline-offset-4">
          Entrar
        </Link>
      </Moldura>
    )
  }

  if (token !== '' && !confirmar.isError) {
    return (
      <Moldura titulo="Confirme seu e-mail">
        <Carregando />
      </Moldura>
    )
  }

  return (
    <Moldura titulo="Confirme seu e-mail">
      <Recusa>{confirmar.isError ? mensagemDoErro(confirmar.error) : LINK_INVALIDO}</Recusa>
      <FormularioDeReenvio />
    </Moldura>
  )
}
