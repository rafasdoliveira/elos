import type { CadastroNaFila, RecusaDeCadastro } from '@elos/contratos'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { aprovarCadastro, buscarCadastro, buscarFila, recusarCadastro } from './api'

export const chavesDosCadastros = {
  fila: ['cadastros', 'fila'] as const,
  cadastro: (id: string) => ['cadastros', id] as const,
}

export function useFila() {
  return useQuery({
    queryKey: chavesDosCadastros.fila,
    queryFn: ({ signal }) => buscarFila(signal),
  })
}

export function useCadastro(id: string) {
  return useQuery({
    queryKey: chavesDosCadastros.cadastro(id),
    queryFn: ({ signal }) => buscarCadastro(id, signal),
    retry: false,
  })
}

// Depois de qualquer resposta, a fila e o cadastro guardados já não valem: a decisão (desta tela ou
// de outro admin, CA-16) tira o cadastro da fila. Ele sai da fila guardada na hora, para não
// aparecer na volta enquanto a nova busca não chega
function useDecisao<T>(id: string, acao: (dados: T) => Promise<void>) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: acao,
    onSettled: () => {
      cliente.setQueryData<CadastroNaFila[]>(chavesDosCadastros.fila, (fila) =>
        fila?.filter((cadastro) => cadastro.id !== id),
      )
      return cliente.invalidateQueries({ queryKey: ['cadastros'] })
    },
  })
}

export function useAprovar(id: string) {
  return useDecisao<void>(id, () => aprovarCadastro(id))
}

export function useRecusar(id: string) {
  return useDecisao<RecusaDeCadastro>(id, (recusa) => recusarCadastro(id, recusa))
}
