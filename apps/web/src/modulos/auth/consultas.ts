import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  buscarSessao,
  confirmarEmail,
  definirNovaSenha,
  entrar,
  reenviarConfirmacao,
  recuperarSenha,
  sair,
} from './api'

export const chavesDaAuth = {
  sessao: ['auth', 'sessao'] as const,
}

// Sem nova tentativa: o 401 já passou pela renovação no cliente HTTP, e repetir não muda a resposta
export function useSessao() {
  return useQuery({
    queryKey: chavesDaAuth.sessao,
    queryFn: ({ signal }) => buscarSessao(signal),
    retry: false,
  })
}

export function useEntrar() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: entrar,
    onSuccess: (sessao) => cliente.setQueryData(chavesDaAuth.sessao, sessao),
  })
}

export function useSair() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: sair,
    // Tudo, e não só a sessão: os dados da conta não podem aparecer para a próxima no mesmo navegador
    onSuccess: () => cliente.clear(),
  })
}

export function useConfirmarEmail() {
  return useMutation({ mutationFn: confirmarEmail })
}

export function useReenviarConfirmacao() {
  return useMutation({ mutationFn: reenviarConfirmacao })
}

export function useRecuperarSenha() {
  return useMutation({ mutationFn: recuperarSenha })
}

export function useDefinirNovaSenha() {
  return useMutation({ mutationFn: definirNovaSenha })
}
