import { respostaDaOferta, type NovaOferta, type RespostaDaOferta } from '@elos/contratos'

import { enviar } from '@/compartilhado/api'

// Rota do doador da SPEC-007

export function publicarOferta(oferta: NovaOferta): Promise<RespostaDaOferta> {
  return enviar('/ofertas', oferta, respostaDaOferta)
}
