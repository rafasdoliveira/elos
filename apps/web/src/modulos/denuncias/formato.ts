import type { AutorDaMensagem, DenunciaNaLista, ResultadoDaDenuncia } from '@elos/contratos'

import { dataEHoraEmFortaleza, dataEmFortaleza, horaEmFortaleza } from '@/compartilhado/horario'

export const LADOS: Record<AutorDaMensagem, string> = {
  doador: 'Doador',
  instituicao: 'Instituição',
}

const RESULTADOS: Record<ResultadoDaDenuncia, string> = {
  procedente: 'Procedente',
  improcedente: 'Improcedente',
}

export const OPCOES_DE_RESULTADO = Object.entries(RESULTADOS) as [ResultadoDaDenuncia, string][]

// "Procedente · admin@exemplo.org · 09/12/2026 16:00" (CA-9)
export function textoDoEncerramento(
  encerramento: NonNullable<DenunciaNaLista['encerramento']>,
): string {
  return `${RESULTADOS[encerramento.resultado]} · ${encerramento.email} · ${dataEHoraEmFortaleza(encerramento.em)}`
}

// "dd/mm HH:MM", como na conversa da SPEC-013
export function quando(iso: string): string {
  return `${dataEmFortaleza(iso).slice(0, 5)} ${horaEmFortaleza(iso)}`
}
