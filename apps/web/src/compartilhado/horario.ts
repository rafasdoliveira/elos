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

// "dd/mm/aaaa HH:MM"
export function dataEHoraEmFortaleza(iso: string): string {
  return `${DATA.format(new Date(iso))} ${horaEmFortaleza(iso)}`
}
