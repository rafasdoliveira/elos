import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
// O RouterProvider de react-router/dom carregaria no Vitest outra cópia do react-router, com outro
// contexto, e os hooks das páginas não achariam o router
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'

import { criarClienteDeConsultas } from '@/compartilhado/consultas'

// As rotas do painel a partir do endereço dado, sem o /painel da base. QueryClient novo por teste e
// sem nova tentativa, para o erro aparecer na hora
export function renderizarRotas(rotas: RouteObject[], endereco = '/') {
  const roteador = createMemoryRouter(rotas, { initialEntries: [endereco] })
  const clienteDeConsultas: QueryClient = criarClienteDeConsultas(
    () => void roteador.navigate('/entrar'),
    { semNovaTentativa: true },
  )
  const resultado = render(
    <QueryClientProvider client={clienteDeConsultas}>
      <RouterProvider router={roteador} />
    </QueryClientProvider>,
  )
  return { ...resultado, roteador, clienteDeConsultas }
}
