import { QueryClient } from '@tanstack/react-query'

import { ErroDaApi } from './api'

// Só vale tentar de novo quando a falha pode ser passageira (rede ou 5xx), e uma vez: erro 4xx e
// resposta fora do contrato voltam iguais na segunda tentativa
export function deveTentarDeNovo(falhas: number, erro: unknown): boolean {
  if (falhas >= 1 || !(erro instanceof ErroDaApi)) return false
  return erro.status === 0 || erro.status >= 500
}

export function criarClienteDeConsultas(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: deveTentarDeNovo },
      // Repetir um envio pode duplicar um cadastro. Sem conexão, o envio falha na hora em vez de
      // ficar pausado para depois: o ADR-029 recusa a fila de ações
      mutations: { retry: false, networkMode: 'always' },
    },
  })
}
