import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { buscarMensagens, enviarMensagem, type LadoDaConversa } from './api'

// Sem WebSocket: a conversa aberta é buscada de novo a cada 10 segundos (SPEC-013, CA-5)
export const INTERVALO_DA_CONVERSA = 10_000

function chaveDaConversa(lado: LadoDaConversa) {
  return ['mensagens', lado.tipo, lado.id] as const
}

export function useMensagens(lado: LadoDaConversa) {
  return useQuery({
    queryKey: chaveDaConversa(lado),
    queryFn: ({ signal }) => buscarMensagens(lado, signal),
    refetchInterval: INTERVALO_DA_CONVERSA,
  })
}

export function useEnviarMensagem(lado: LadoDaConversa) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (texto: string) => enviarMensagem({ lado, texto }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: chaveDaConversa(lado) }),
  })
}
