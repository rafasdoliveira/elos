import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'

// Inter servida pelo próprio web, sem CDN de fontes (#187)
import '@fontsource-variable/inter'
import './index.css'
import { definirAoTerminarSessao } from './compartilhado/api'
import { criarClienteDeConsultas } from './compartilhado/consultas'
import { lerConexaoDoNavegador } from './compartilhado/guardados'
import { registrarServiceWorker } from './compartilhado/instalacao'
import { quandoASessaoTerminar } from './modulos/auth'
import { rotas } from './rotas'

const clienteDeConsultas = criarClienteDeConsultas()
const roteador = createBrowserRouter(rotas)
definirAoTerminarSessao(quandoASessaoTerminar(roteador, clienteDeConsultas))
registrarServiceWorker()
lerConexaoDoNavegador()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteDeConsultas}>
      <RouterProvider router={roteador} />
    </QueryClientProvider>
  </StrictMode>,
)
