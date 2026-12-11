import { z } from 'zod'

// Cadastro do estabelecimento doador (SPEC-001)

const PESOS_DO_PRIMEIRO_DIGITO = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
const PESOS_DO_SEGUNDO_DIGITO = [6, ...PESOS_DO_PRIMEIRO_DIGITO]

// Desde julho de 2026 a Receita emite CNPJ alfanumérico: cada caractere vale o código ASCII
// menos 48 (0 a 9 continuam valendo 0 a 9; A vale 17), e os dois dígitos verificadores são números
function digitoVerificador(base: string, pesos: number[]): number {
  const soma = [...base].reduce((total, caractere, i) => {
    return total + (caractere.charCodeAt(0) - 48) * (pesos[i] ?? 0)
  }, 0)
  const resto = soma % 11
  return resto < 2 ? 0 : 11 - resto
}

export function cnpjValido(valor: string): boolean {
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(valor) || /^(.)\1{13}$/.test(valor)) return false
  const primeiro = digitoVerificador(valor.slice(0, 12), PESOS_DO_PRIMEIRO_DIGITO)
  const segundo = digitoVerificador(valor.slice(0, 12) + primeiro, PESOS_DO_SEGUNDO_DIGITO)
  return valor.endsWith(`${primeiro}${segundo}`)
}

const MENSAGEM_DE_CNPJ_INVALIDO = 'CNPJ inválido. Confira os números.'

// Aceita com ou sem máscara e devolve só os 14 caracteres, em maiúsculas
// Com a máscara, o CNPJ tem 18 caracteres
export const cnpj = z
  .string()
  .max(18, { error: MENSAGEM_DE_CNPJ_INVALIDO })
  .transform((valor) => valor.replace(/[.\-/\s]/g, '').toUpperCase())
  .refine(cnpjValido, { error: MENSAGEM_DE_CNPJ_INVALIDO })

const obrigatorio = z.string().trim().min(1, { error: 'Campo obrigatório.' })

// Os mesmos máximos vão no maxLength dos campos da tela de cadastro (#275)
export const LIMITES_DO_CADASTRO = {
  cnpj: 18,
  responsavel: 120,
  email: 254,
  // O mesmo do login e da nova senha: o argon2 não recebe um texto de qualquer tamanho
  senha: 256,
  razaoSocial: 200,
  endereco: 300,
  responsavelTecnico: 120,
  registroNoConselho: 40,
} as const

export function ateCaracteres(maximo: number) {
  return { error: `Use até ${maximo} caracteres.` }
}

export const cadastroDeDoador = z.object({
  cnpj,
  responsavel: obrigatorio.max(
    LIMITES_DO_CADASTRO.responsavel,
    ateCaracteres(LIMITES_DO_CADASTRO.responsavel),
  ),
  email: z
    .email({ error: 'Informe um e-mail válido.' })
    .max(LIMITES_DO_CADASTRO.email, ateCaracteres(LIMITES_DO_CADASTRO.email)),
  senha: z
    .string()
    .min(10, { error: 'A senha precisa ter pelo menos 10 caracteres.' })
    .max(LIMITES_DO_CADASTRO.senha, ateCaracteres(LIMITES_DO_CADASTRO.senha)),
  aceiteDosTermos: z.literal(true, {
    error: 'Aceite os termos de uso e a política de privacidade.',
  }),
  // Só valem quando a consulta do CNPJ não respondeu (CA-6); com a consulta feita, a api usa os dela
  razaoSocial: obrigatorio
    .max(LIMITES_DO_CADASTRO.razaoSocial, ateCaracteres(LIMITES_DO_CADASTRO.razaoSocial))
    .optional(),
  endereco: obrigatorio
    .max(LIMITES_DO_CADASTRO.endereco, ateCaracteres(LIMITES_DO_CADASTRO.endereco))
    .optional(),
})

// GET /cnpj/{cnpj}?para=instituicao confere também a natureza jurídica (SPEC-004, CA-3)
export const destinoDaConsulta = z.enum(['instituicao']).optional()

export const respostaDaConsultaDoCnpj = z.discriminatedUnion('resultado', [
  z.object({ resultado: z.literal('ativo'), razaoSocial: z.string(), endereco: z.string() }),
  z.object({ resultado: z.literal('inativo'), situacao: z.string() }),
  z.object({ resultado: z.literal('inexistente') }),
  z.object({ resultado: z.literal('ja-cadastrado') }),
  // Só na consulta para instituição: natureza jurídica fora da tabela da SPEC-004 (CA-3)
  z.object({ resultado: z.literal('natureza-recusada') }),
  z.object({ resultado: z.literal('indisponivel') }),
])

export const respostaDoCadastroDeDoador = z.object({
  razaoSocial: z.string(),
  consulta: z.enum(['feita', 'pendente']),
  // ISO 8601; só quando a consulta ficou pendente (CA-14)
  proximaTentativa: z.iso.datetime().optional(),
})

export type CadastroDeDoador = z.infer<typeof cadastroDeDoador>
export type RespostaDaConsultaDoCnpj = z.infer<typeof respostaDaConsultaDoCnpj>
export type RespostaDoCadastroDeDoador = z.infer<typeof respostaDoCadastroDeDoador>
