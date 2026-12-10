import {
  LIMITES_DA_CONFIGURACAO as LIMITES,
  type ConfiguracaoDaSimulacao,
  type RespostaDaConfiguracao,
} from '@elos/contratos'
import { z } from 'zod'

type Limite = { min: number; max: number }

// Sem ponto de milhar: a mensagem mostra o limite do jeito que o campo aceita (1440, 1000,00)
const numero = new Intl.NumberFormat('pt-BR', { useGrouping: false })
const reais = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
})

function mensagem(min: string, max: string): string {
  return `Use um valor de ${min} a ${max}.`
}

// Os campos são texto, como o operador digita; a conversão e o limite dão uma mensagem só (CA-11)
function inteiro({ min, max }: Limite) {
  const recusa = mensagem(numero.format(min), numero.format(max))
  return z.string().transform((texto, contexto) => {
    const valor = /^\d+$/.test(texto.trim()) ? Number(texto.trim()) : Number.NaN
    if (valor >= min && valor <= max) return valor
    contexto.addIssue({ code: 'custom', message: recusa })
    return z.NEVER
  })
}

// Em reais na tela, com vírgula ou ponto e até dois decimais; em centavos no servidor
function emReais({ min, max }: Limite) {
  const recusa = mensagem(reais.format(min / 100), reais.format(max / 100))
  return z.string().transform((texto, contexto) => {
    const limpo = texto.trim()
    const valor = /^\d+([.,]\d{1,2})?$/.test(limpo)
      ? Math.round(Number(limpo.replace(',', '.')) * 100)
      : Number.NaN
    if (valor >= min && valor <= max) return valor
    contexto.addIssue({ code: 'custom', message: recusa })
    return z.NEVER
  })
}

const tarifa = z
  .object({
    base: emReais(LIMITES.baseEmCentavos),
    porKm: emReais(LIMITES.porKmEmCentavos),
    prazo: inteiro(LIMITES.prazoEmMinutos),
  })
  .transform(({ base, porKm, prazo }) => ({
    baseEmCentavos: base,
    porKmEmCentavos: porKm,
    prazoEmMinutos: prazo,
  }))

export const esquemaDoFormulario = z.object({
  modoManual: z.boolean(),
  minutosAteDesignar: inteiro(LIMITES.minutos),
  minutosAteColeta: inteiro(LIMITES.minutos),
  minutosAteEntrega: inteiro(LIMITES.minutos),
  falhaSemEntregador: inteiro(LIMITES.porcentagem),
  falhaCancelamento: inteiro(LIMITES.porcentagem),
  tarifas: z.object({ moto: tarifa, carro: tarifa }),
}) satisfies z.ZodType<ConfiguracaoDaSimulacao, unknown>

export type ValoresDoFormulario = z.input<typeof esquemaDoFormulario>

function tarifaParaOFormulario({
  baseEmCentavos,
  porKmEmCentavos,
  prazoEmMinutos,
}: ConfiguracaoDaSimulacao['tarifas']['moto']) {
  return {
    base: reais.format(baseEmCentavos / 100),
    porKm: reais.format(porKmEmCentavos / 100),
    prazo: String(prazoEmMinutos),
  }
}

export function paraOFormulario(configuracao: RespostaDaConfiguracao): ValoresDoFormulario {
  return {
    modoManual: configuracao.modoManual,
    minutosAteDesignar: String(configuracao.minutosAteDesignar),
    minutosAteColeta: String(configuracao.minutosAteColeta),
    minutosAteEntrega: String(configuracao.minutosAteEntrega),
    falhaSemEntregador: String(configuracao.falhaSemEntregador),
    falhaCancelamento: String(configuracao.falhaCancelamento),
    tarifas: {
      moto: tarifaParaOFormulario(configuracao.tarifas.moto),
      carro: tarifaParaOFormulario(configuracao.tarifas.carro),
    },
  }
}
