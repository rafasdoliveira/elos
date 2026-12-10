import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { ErroDaApi } from './api'

function semSessao(erro: unknown): boolean {
  return erro instanceof ErroDaApi && erro.status === 401
}

// Qualquer 401 fora do login quer dizer que a sessão acabou: o painel volta à tela de entrar (CA-5)
export function criarClienteDeConsultas(
  aoPerderSessao: () => void,
  { semNovaTentativa = false } = {},
): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: (erro) => semSessao(erro) && aoPerderSessao() }),
    mutationCache: new MutationCache({
      onError: (erro, _variaveis, _contexto, mutacao) => {
        if (semSessao(erro) && mutacao.options.mutationKey?.[0] !== 'entrar') aoPerderSessao()
      },
    }),
    defaultOptions: {
      queries: {
        retry: semNovaTentativa
          ? false
          : (falhas, erro) => !(erro instanceof ErroDaApi && erro.status < 500) && falhas < 2,
      },
      mutations: { retry: false },
    },
  })
}
