import { useMutation } from '@tanstack/react-query'

import { cadastrarInstituicao } from './api'

export function useCadastrarInstituicao() {
  return useMutation({ mutationFn: cadastrarInstituicao })
}
