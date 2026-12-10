import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import '@fontsource-variable/inter'
import './index.css'
import { criarClienteDeConsultas } from './compartilhado/consultas'
import { rotas } from './rotas'

const roteador = createBrowserRouter(rotas, { basename: '/painel' })
const clienteDeConsultas = criarClienteDeConsultas(() => {
  clienteDeConsultas.clear()
  void roteador.navigate('/entrar', { replace: true })
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteDeConsultas}>
      <RouterProvider router={roteador} />
    </QueryClientProvider>
  </StrictMode>,
)
