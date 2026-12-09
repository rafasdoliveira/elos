import { z } from 'zod'

// Pesos, prazos e distância da conexão, ajustados pelo admin (SPEC-021, ADR-019, ADR-026)

// Os valores fixos da SPEC-010: valem enquanto o admin não salvar nenhuma mudança
export const VALORES_INICIAIS_DA_PONTUACAO = {
  pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
  prazoPereciveisHoras: 2,
  prazoDemaisHoras: 24,
  digitosDoCep: 2,
} as const

export const MENSAGEM_DE_PONTUACAO_DESATUALIZADA =
  'A configuração mudou enquanto você editava. Confira os valores novos.'

// O campo do formulário chega como texto: só um inteiro escrito em dígitos vira número; vazio fica
// sem valor e o resto ("10.5", "1e1", "0x1e") segue texto, para cair na mensagem do campo
function paraInteiro(valor: unknown): unknown {
  if (typeof valor !== 'string') return valor
  const texto = valor.trim()
  if (texto === '') return undefined
  return /^-?\d+$/.test(texto) ? Number(texto) : valor
}

function inteiroEntre(minimo: number, maximo: number, mensagem: string) {
  return z.preprocess(
    paraInteiro,
    z.number({ error: mensagem }).int(mensagem).min(minimo, mensagem).max(maximo, mensagem),
  )
}

const peso = inteiroEntre(0, 100, 'Informe um número inteiro de 0 a 100.')

export const pesosDaPontuacao = z
  .object({ prioridade: peso, urgencia: peso, proximidade: peso, equidade: peso })
  .superRefine((pesos, ctx) => {
    const valores = Object.values(pesos)
    // O peso fora da regra já tem a mensagem dele; a soma só vale com os quatro certos
    if (!valores.every((valor) => Number.isInteger(valor) && valor >= 0 && valor <= 100)) return
    const soma = valores.reduce((total, valor) => total + valor, 0)
    if (soma !== 100) {
      ctx.addIssue({ code: 'custom', message: `Os pesos precisam somar 100 (hoje: ${soma}).` })
    }
  })

export const valoresDaPontuacao = z.object({
  pesos: pesosDaPontuacao,
  // Mínimos do ADR-026; os tetos foram decididos pelo dono em 2026-12-09
  prazoPereciveisHoras: inteiroEntre(2, 24, 'Use de 2 a 24 horas.'),
  prazoDemaisHoras: inteiroEntre(24, 72, 'Use de 24 a 72 horas.'),
  // A distância máxima no MVP: quantos dos primeiros dígitos do CEP precisam ser iguais
  digitosDoCep: inteiroEntre(2, 5, 'Use de 2 a 5 dígitos.'),
})

// versao: o id da versão que o admin leu; null enquanto valem os valores iniciais (CA-7)
export const versaoDaPontuacao = z.uuid().nullable()

export const edicaoDaPontuacao = valoresDaPontuacao.extend({ versao: versaoDaPontuacao })

export const configuracaoDaPontuacao = edicaoDaPontuacao

export const campoDaPontuacao = z.enum([
  'prioridade',
  'urgencia',
  'proximidade',
  'equidade',
  'prazoPereciveisHoras',
  'prazoDemaisHoras',
  'digitosDoCep',
])

export const mudancaDaPontuacao = z.object({
  id: z.uuid(),
  em: z.iso.datetime(),
  // Só o admin vê o histórico, e a lista de administradores já mostra os e-mails (SPEC-009)
  email: z.string(),
  campos: z.array(z.object({ campo: campoDaPontuacao, de: z.number(), para: z.number() })),
})

export const historicoDaPontuacao = z.array(mudancaDaPontuacao)

export type PesosDaPontuacao = z.infer<typeof pesosDaPontuacao>
export type ValoresDaPontuacao = z.infer<typeof valoresDaPontuacao>
export type EdicaoDaPontuacao = z.infer<typeof edicaoDaPontuacao>
export type ConfiguracaoDaPontuacao = z.infer<typeof configuracaoDaPontuacao>
export type CampoDaPontuacao = z.infer<typeof campoDaPontuacao>
export type MudancaDaPontuacao = z.infer<typeof mudancaDaPontuacao>
