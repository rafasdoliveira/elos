import type { RouteObject } from 'react-router'

import { ComPerfil } from '@/modulos/auth'

import { PaginaConversaDoDoador } from './PaginaConversaDoDoador'

// A conversa da instituição fica na proposta; a do doador, numa página da oferta (SPEC-013)
export const rotasDasMensagens: RouteObject[] = [
  {
    path: 'doador/ofertas/:id/retirada',
    element: (
      <ComPerfil perfil="empresa">
        <PaginaConversaDoDoador />
      </ComPerfil>
    ),
  },
]
