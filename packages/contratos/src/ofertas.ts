import { z } from 'zod'

// Oferta do estabelecimento doador (SPEC-007)

export const MENSAGEM_DE_VALIDADE_CURTA =
  'A validade precisa ser a partir de amanhã. Produtos que vencem hoje não podem ser doados pelo Elos.'
export const MENSAGEM_DE_CATEGORIA_FECHADA = 'Esta categoria ainda não está aberta.'

const OBRIGATORIO = 'Campo obrigatório.'
const MAIOR_QUE_ZERO = 'Informe um valor maior que zero.'

// Medicamentos entra no formato para a api recusar com o motivo (CA-13); a categoria segue fechada
// até a spec de medicamentos (ADR-020)
export const categoriaDaOferta = z.enum(
  ['alimentos', 'higiene', 'limpeza', 'outros', 'medicamentos'],
  { error: OBRIGATORIO },
)

export const modoDaOferta = z.enum(['moto', 'carro', 'retirada'])

const positivo = z.number({ error: OBRIGATORIO }).positive({ error: MAIOR_QUE_ZERO })

export const itemDaOferta = z.object({
  quantidade: z
    .number({ error: OBRIGATORIO })
    .int({ error: 'Informe um número inteiro.' })
    .positive({ error: MAIOR_QUE_ZERO })
    // Fora da spec: evita estourar o inteiro do banco com um número gigante
    .max(100000, { error: 'Informe uma quantidade até 100000.' }),
  // Em kg e cm; o peso e as medidas são da unidade, como vai embalada (ADR-018)
  pesoDaUnidade: positivo,
  comprimento: positivo,
  largura: positivo,
  altura: positivo,
  fragil: z.boolean(),
  refrigerado: z.boolean(),
})

// Telefone com DDD: de 10 a 13 dígitos, com espaço, hífen, parênteses e + (SPEC-019, CA-7 e CA-12).
// Um CNPJ, com 14 dígitos, não passa
export const MENSAGEM_DE_TELEFONE = 'Informe um telefone com DDD.'

export function telefoneValido(valor: string | undefined): boolean {
  if (!valor || !/^\+?[\d\s()-]+$/.test(valor.trim())) return false
  const digitos = valor.replace(/\D/g, '').length
  return digitos >= 10 && digitos <= 13
}

export const telefoneComDdd = z
  .string({ error: MENSAGEM_DE_TELEFONE })
  .trim()
  .refine(telefoneValido, { error: MENSAGEM_DE_TELEFONE })

export const camposDaNovaOferta = z.object({
  produto: z
    .string({ error: OBRIGATORIO })
    .trim()
    .min(1, { error: OBRIGATORIO })
    .max(120, { error: 'Use até 120 caracteres.' }),
  categoria: categoriaDaOferta,
  // AAAA-MM-DD, o dia em Fortaleza; a api recusa a de hoje ou anterior (CA-10)
  validade: z.iso.date({ error: OBRIGATORIO }),
  condicoes: z.string().trim().max(500, { error: 'Use até 500 caracteres.' }).optional(),
  itens: z
    .array(itemDaOferta)
    .min(1, { error: 'Adicione pelo menos um item.' })
    .max(20, { error: 'Use até 20 itens.' }),
  // Só para quando a oferta vai de moto ou carro: o entregador liga na coleta (SPEC-019, CA-12)
  telefoneParaColeta: z.string().trim().optional(),
})

// Separado dos campos para o web estendê-los (a validade pelo relógio do aparelho) e repetir a regra
export function exigirTelefoneParaEntrega(
  oferta: { itens: readonly ItemDaOferta[]; telefoneParaColeta?: string | undefined },
  contexto: z.RefinementCtx,
): void {
  if (modoDaEntrega(oferta.itens) === 'retirada') return
  if (telefoneValido(oferta.telefoneParaColeta)) return
  contexto.addIssue({ code: 'custom', path: ['telefoneParaColeta'], message: MENSAGEM_DE_TELEFONE })
}

export const novaOferta = camposDaNovaOferta.superRefine(exigirTelefoneParaEntrega)

export const respostaDaOferta = z.object({
  id: z.uuid(),
  modo: modoDaOferta,
})

// Ofertas do próprio doador (SPEC-008): sem dados do doador nem as condições (CA-5)
export const MENSAGEM_DE_OFERTA_NAO_ENCONTRADA = 'Oferta não encontrada.'

// Retirada pelo código (SPEC-012). Sem 0, O, 1, I e L, que se confundem ao ler em voz alta
export const ALFABETO_DO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const MENSAGEM_DO_CODIGO = 'Informe o código de 6 caracteres.'
export const MENSAGEM_DE_CODIGO_ERRADO = 'Código não confere. Confira com quem veio buscar.'
export const MENSAGEM_DE_OFERTA_SEM_RETIRADA = 'Esta oferta não está aguardando retirada.'

// Maiúsculas e minúsculas e os espaços nas pontas não contam (CA-6, CA-8)
export const corpoDaRetirada = z.object({
  codigo: z
    .string({ error: MENSAGEM_DO_CODIGO })
    .trim()
    .toUpperCase()
    .length(6, { error: MENSAGEM_DO_CODIGO }),
})

export type CorpoDaRetirada = z.infer<typeof corpoDaRetirada>

// Na api, o formato é conferido no service, para o 400 levar a mesma mensagem do web (CA-8)
export const corpoDaRetiradaNaApi = z.object({ codigo: z.unknown() })
export type CorpoDaRetiradaNaApi = z.infer<typeof corpoDaRetiradaNaApi>
export const MENSAGEM_DE_OFERTA_NAO_CANCELAVEL =
  'Só ofertas aguardando conexão podem ser canceladas.'

// em-proposta: aguardando a resposta da instituição (SPEC-010); conectada: aceita (SPEC-011)
export const situacaoDaOferta = z.enum([
  'disponivel',
  'em-proposta',
  'conectada',
  // Retirada confirmada pelo código (SPEC-012)
  'concluida',
  'expirada',
  'cancelada',
])

export const ofertaDoDoador = z.object({
  id: z.uuid(),
  produto: z.string(),
  categoria: categoriaDaOferta,
  validade: z.iso.date(),
  itens: z.number().int().positive(),
  modo: modoDaOferta,
  situacao: situacaoDaOferta,
  // Na oferta conectada que vai por entrega: o código do provedor, para conferir com o entregador
  // (SPEC-019, CA-13). Nada da instituição
  codigoDaEntrega: z.string().optional(),
})

export const ofertasDoDoador = z.array(ofertaDoDoador)

export type SituacaoDaOferta = z.infer<typeof situacaoDaOferta>
export type OfertaDoDoador = z.infer<typeof ofertaDoDoador>
export type CategoriaDaOferta = z.infer<typeof categoriaDaOferta>
export type ModoDaOferta = z.infer<typeof modoDaOferta>
export type ItemDaOferta = z.infer<typeof itemDaOferta>
export type NovaOferta = z.infer<typeof novaOferta>
export type RespostaDaOferta = z.infer<typeof respostaDaOferta>

// Limites do veículo, decididos na SPEC-007. Em gramas e cm³, para a soma de decimais como 0,1 kg
// não errar a comparação no limite exato (CA-9)
const MOTO = { gramas: 20_000, cm3: 60_000 }
const CARRO = { gramas: 150_000, cm3: 500_000 }

// Mesma regra na prévia do web, na api e, depois, no serviço de entregas (ADR-018)
export function modoDaEntrega(itens: readonly ItemDaOferta[]): ModoDaOferta {
  if (itens.some((item) => item.refrigerado)) return 'retirada'
  const gramas = Math.round(
    itens.reduce((soma, item) => soma + item.quantidade * item.pesoDaUnidade * 1000, 0),
  )
  const cm3 = Math.round(
    itens.reduce(
      (soma, item) => soma + item.quantidade * item.comprimento * item.largura * item.altura,
      0,
    ),
  )
  if (gramas <= MOTO.gramas && cm3 <= MOTO.cm3) return 'moto'
  if (gramas <= CARRO.gramas && cm3 <= CARRO.cm3) return 'carro'
  return 'retirada'
}

// O en-CA formata a data como AAAA-MM-DD
const DIA_EM_FORTALEZA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Fortaleza',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function hojeEmFortaleza(agora: Date): string {
  return DIA_EM_FORTALEZA.format(agora)
}

// A validade de hoje não basta: a conexão, o prazo da proposta e a entrega podem passar dela, e o
// produto chegaria vencido (CA-10, #269)
export function validadeAntesDeAmanha(validade: string, agora: Date): boolean {
  return validade <= hojeEmFortaleza(agora)
}
