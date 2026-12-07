import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
// O RouterProvider de react-router/dom carregaria no Vitest outra cópia do react-router, com outro
// contexto, e os hooks das páginas não achariam o router
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router'

// QueryClient novo por teste, para o cache de um não vazar no outro, e sem nova tentativa, para o
// erro aparecer na hora
function criarClienteDoTeste(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

// Renderiza as rotas dadas (as do app, em rotas.tsx, ou as de um teste) a partir do endereço dado
export function renderizarRotas(rotas: RouteObject[], endereco = '/') {
  const roteador = createMemoryRouter(rotas, { initialEntries: [endereco] })
  const clienteDeConsultas = criarClienteDoTeste()
  const resultado = render(
    <QueryClientProvider client={clienteDeConsultas}>
      <RouterProvider router={roteador} />
    </QueryClientProvider>,
  )
  return { ...resultado, roteador, clienteDeConsultas }
}

// Renderiza um componente solto, com o router e o QueryClient que ele espera ter em volta
export function renderizar(elemento: ReactElement) {
  return renderizarRotas([{ path: '*', element: elemento }])
}
