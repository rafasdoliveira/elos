import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { entrar, lerSessao, sair } from './api'

const CHAVE_DA_SESSAO = ['sessao']

export function useSessao() {
  return useQuery({
    queryKey: CHAVE_DA_SESSAO,
    queryFn: ({ signal }) => lerSessao(signal),
    retry: false,
  })
}

export function useEntrar() {
  const clienteDeConsultas = useQueryClient()
  return useMutation({
    // A chave tira o 401 do login da regra de "sessão acabou" do cliente de consultas
    mutationKey: ['entrar'],
    mutationFn: entrar,
    onSuccess: (sessao) => clienteDeConsultas.setQueryData(CHAVE_DA_SESSAO, sessao),
  })
}

export function useSair() {
  const clienteDeConsultas = useQueryClient()
  return useMutation({
    mutationFn: sair,
    onSettled: () => clienteDeConsultas.clear(),
  })
}
