import type { Perfil } from '@elos/contratos'
import { Navigate, useNavigate } from 'react-router'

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

const TITULOS: Record<Perfil, string> = {
  empresa: 'Painel do doador',
  instituicao: 'Painel da instituição',
  admin: 'Painel do admin',
}

// PENDENTE: provisório; o conteúdo de cada painel vem das HUs do perfil (SPEC-002, "Fora de escopo")
export function Painel({ perfil }: { perfil: Perfil }) {
  const sessao = useSessao()
  const sair = useSair()
  const navegar = useNavigate()

  if (sessao.isPending) return <Carregando />
  if (sessao.isError) return <Navigate to="/entrar" replace />
  // A api é quem autoriza; aqui só se evita mostrar o painel de outro perfil
  if (sessao.data.perfil !== perfil) {
    return <Navigate to={painelDoPerfil(sessao.data.perfil)} replace />
  }

  return (
    <Moldura titulo={TITULOS[perfil]}>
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
    </Moldura>
  )
}
