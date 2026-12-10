import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { buscarHistoricoDaPontuacao, buscarPontuacao, salvarPontuacao } from './api'

export const chavesDaPontuacao = {
  atual: ['pontuacao', 'atual'] as const,
  historico: ['pontuacao', 'historico'] as const,
}

export function usePontuacao() {
  return useQuery({
    queryKey: chavesDaPontuacao.atual,
    queryFn: ({ signal }) => buscarPontuacao(signal),
    // Sem busca ao voltar para a aba: trocaria os campos que o admin edita pelos de outro admin, sem
    // aviso, e o 409 do CA-7 não apareceria. A configuração muda só depois de salvar
    refetchOnWindowFocus: false,
  })
}

export function useHistoricoDaPontuacao() {
  return useQuery({
    queryKey: chavesDaPontuacao.historico,
    queryFn: ({ signal }) => buscarHistoricoDaPontuacao(signal),
  })
}

// Mesmo na recusa (outro admin salvou antes, CA-7), a configuração e o histórico são buscados de novo
export function useSalvarPontuacao() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: salvarPontuacao,
    onSettled: () => cliente.invalidateQueries({ queryKey: ['pontuacao'] }),
  })
}
