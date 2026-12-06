import { randomBytes } from 'node:crypto'

import { traceId as formatoDoTraceId } from '@prato-cheio/contratos'

export const HEADER_DO_TRACE_ID = 'X-Trace-Id'

// Só o formato do W3C é aceito (ADR-014): um valor qualquer vindo de fora entraria em toda linha de
// log da requisição. O id só de zeros é inválido pelo W3C.
export function lerOuGerarTraceId(recebido: string | string[] | undefined): string {
  const valor = (Array.isArray(recebido) ? recebido[0] : recebido)?.trim().toLowerCase()
  if (valor && formatoDoTraceId.safeParse(valor).success && !/^0+$/.test(valor)) return valor
  return randomBytes(16).toString('hex')
}
