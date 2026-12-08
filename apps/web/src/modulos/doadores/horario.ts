// Horas e minutos no fuso de Fortaleza, seja qual for o fuso do aparelho (SPEC-001, CA-14)
const FORMATO = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Fortaleza',
})

export function horaEmFortaleza(iso: string): string {
  return FORMATO.format(new Date(iso))
}
