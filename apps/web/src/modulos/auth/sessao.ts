import type { Perfil } from '@elos/contratos'
import type { QueryClient } from '@tanstack/react-query'

import { apagarTudoGuardado } from '@/compartilhado/guardados'

const PAINEIS: Record<Perfil, string> = {
  empresa: '/doador',
  instituicao: '/instituicao',
  admin: '/admin',
}

export function painelDoPerfil(perfil: Perfil): string {
  return PAINEIS[perfil]
}

export const AVISO_DE_SESSAO_TERMINADA = 'Sua sessão terminou. Entre de novo.'

// O aviso vai no state da navegação, e não na URL; ele fica no histórico, então recarregar o
// /entrar mostra o aviso de novo
export type EstadoDoEntrar = { aviso?: string } | null

type Roteador = {
  navigate: (destino: string, opcoes: { replace: boolean; state: EstadoDoEntrar }) => unknown
}

// Ligada ao cliente HTTP no main.tsx: chamada quando a renovação da sessão falha (CA-13)
export function quandoASessaoTerminar(roteador: Roteador, cliente: QueryClient): () => void {
  return () => {
    // Tudo, e não só a sessão: os dados da conta não podem aparecer para a próxima no mesmo navegador
    cliente.clear()
    apagarTudoGuardado()
    void roteador.navigate('/entrar', {
      replace: true,
      state: { aviso: AVISO_DE_SESSAO_TERMINADA },
    })
  }
}
