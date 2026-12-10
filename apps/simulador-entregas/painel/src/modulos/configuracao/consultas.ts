import type { ConfiguracaoDaSimulacao, RespostaDaConfiguracao } from '@elos/contratos'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { lerConfiguracao, salvarConfiguracao } from './api'

const CHAVE = ['configuracao']

export function useConfiguracao() {
  return useQuery({ queryKey: CHAVE, queryFn: ({ signal }) => lerConfiguracao(signal) })
}

// O PUT responde 204: a tela guarda o que foi enviado, com a URL do webhook que não muda
export function useSalvarConfiguracao() {
  const clienteDeConsultas = useQueryClient()
  return useMutation({
    mutationFn: salvarConfiguracao,
    onSuccess: (_resposta, enviada: ConfiguracaoDaSimulacao) => {
      clienteDeConsultas.setQueryData<RespostaDaConfiguracao>(CHAVE, (atual) =>
        atual ? { ...atual, ...enviada } : atual,
      )
    },
  })
}
