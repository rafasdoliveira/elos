import { useMutation } from '@tanstack/react-query'

import { publicarOferta } from './api'

export function usePublicarOferta() {
  return useMutation({ mutationFn: publicarOferta })
}
