// Datas e horas no fuso de Fortaleza, seja qual for o fuso do aparelho (SPEC-001, CA-14; SPEC-003)
const FUSO = 'America/Fortaleza'

const HORA = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: FUSO,
})

const DATA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: FUSO,
})

export function horaEmFortaleza(iso: string): string {
  return HORA.format(new Date(iso))
}

// "dd/mm/aaaa"
export function dataEmFortaleza(iso: string): string {
  return DATA.format(new Date(iso))
}

const HORA_EM_MS = 3_600_000

// "faltam 3 h" ou "faltam 2 dias", para o prazo se ler sem fazer conta. Nada se já passou
export function tempoQueFalta(iso: string, agora = Date.now()): string | undefined {
  const falta = new Date(iso).getTime() - agora
  if (falta <= 0) return undefined
  const horas = Math.floor(falta / HORA_EM_MS)
  if (horas === 0) return 'falta menos de 1 h'
  if (horas === 1) return 'falta 1 h'
  if (horas < 48) return `faltam ${horas} h`
  return `faltam ${Math.floor(horas / 24)} dias`
}

// "dd/mm/aaaa HH:MM"
export function dataEHoraEmFortaleza(iso: string): string {
  return `${DATA.format(new Date(iso))} ${horaEmFortaleza(iso)}`
}
