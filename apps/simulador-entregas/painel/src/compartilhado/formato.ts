const FUSO = 'America/Fortaleza'

const dinheiro = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function emReais(centavos: number): string {
  return dinheiro.format(centavos / 100)
}

// Sempre no fuso de Fortaleza, seja qual for o do computador do operador (SPEC-024)
export function emDataHora(iso: string): string {
  return dataHora.format(new Date(iso))
}

export const ROTULOS_DOS_VEICULOS: Record<'moto' | 'carro', string> = {
  moto: 'Moto',
  carro: 'Carro',
}
