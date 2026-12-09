import type { Perfil } from '@elos/contratos'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { Button } from '@/components/ui/button'

import { useSair, useSessao } from './consultas'
import { Carregando, Moldura, Recusa } from '@/compartilhado/paginas/Moldura'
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
  if (sessao.isPending) return <Carregando />
  if (sessao.isError) return <Navigate to="/entrar" replace />
  if (sessao.data.perfil !== perfil) {
    return <Navigate to={painelDoPerfil(sessao.data.perfil)} replace />
  }
  return children
}

export function BotaoSair() {
  const sair = useSair()
  const navegar = useNavigate()
  return (
    <>
      {sair.isError && <Recusa>{mensagemDoErro(sair.error)}</Recusa>}
      <Button
        variant="outline"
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

// PENDENTE: provisório; o conteúdo do painel da instituição vem das HUs dela (SPEC-002, "Fora de escopo")
export function PainelDaInstituicao() {
  return (
    <ComPerfil perfil="instituicao">
      <Moldura titulo="Painel da instituição">
        <Button asChild className="w-full">
          <Link to="/instituicao/necessidades">Necessidades</Link>
        </Button>
        <BotaoSair />
      </Moldura>
    </ComPerfil>
  )
}
