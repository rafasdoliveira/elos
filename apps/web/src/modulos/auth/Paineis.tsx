import type { Perfil } from '@elos/contratos'
import type { ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { ehFalhaDeRede } from '@/compartilhado/guardados'
import { Button } from '@/components/ui/button'

import { useSair, useSessao } from './consultas'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { painelDoPerfil } from './sessao'

// "/": quem tem sessão vai ao painel do perfil; quem não tem, ao /entrar (CA-10)
export function Inicio() {
  const sessao = useSessao()
  if (sessao.isPending) return <Carregando />
  if (sessao.isError) return <Navigate to="/entrar" replace />
  return <Navigate to={painelDoPerfil(sessao.data.perfil)} replace />
}

// Só mostra a tela para quem tem sessão do perfil; sem sessão, leva ao /entrar, e de outro perfil,
// ao painel dele. A api é quem autoriza; aqui só se evita mostrar a tela de outro perfil
export function ComPerfil({ perfil, children }: { perfil: Perfil; children: ReactNode }) {
  const sessao = useSessao()
  // Sem conexão, a sessão não pode ser conferida e a consulta fica pausada: a área abre só com o
  // que ficou guardado no aparelho, que sai junto com a conta (SPEC-018). A api continua decidindo
  // tudo quando a conexão voltar
  if (sessao.isPending && sessao.fetchStatus === 'paused') return children
  if (sessao.isError && ehFalhaDeRede(sessao.error)) return children
  if (sessao.isPending) return <Carregando />
  if (sessao.isError) return <Navigate to="/entrar" replace />
  if (sessao.data.perfil !== perfil) {
    return <Navigate to={painelDoPerfil(sessao.data.perfil)} replace />
  }
  return children
}

export function BotaoSair({ className }: { className?: string }) {
  const sair = useSair()
  const navegar = useNavigate()
  return (
    <>
      {sair.isError && <Recusa>{mensagemDoErro(sair.error)}</Recusa>}
      <Button
        variant="outline"
        className={className}
        disabled={sair.isPending}
        onClick={() =>
          sair.mutate(undefined, { onSuccess: () => void navegar('/entrar', { replace: true }) })
        }
      >
        Sair
      </Button>
    </>
  )
}
