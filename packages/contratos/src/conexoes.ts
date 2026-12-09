import { z } from 'zod'

import { categoriaDaNecessidade, unidadeDaNecessidade } from './necessidades.js'

// Propostas da instituição (SPEC-011). Nada do doador: nem nome, CNPJ, endereço, CEP, e-mail,
// condições da oferta nem o id dele (ADR-008, CA-6)

export const MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA = 'Proposta não encontrada.'
export const MENSAGEM_DE_PROPOSTA_RESPONDIDA = 'Esta proposta não está mais aguardando resposta.'

export const situacaoDaProposta = z.enum(['pendente', 'aceita', 'recusada', 'expirada'])

export const propostaNaLista = z.object({
  id: z.uuid(),
  produto: z.string(),
  categoria: categoriaDaNecessidade,
  situacao: situacaoDaProposta,
  prazo: z.iso.datetime(),
  // Só depois da retirada confirmada pelo doador (SPEC-012, CA-10 e CA-11)
  retiradaEm: z.iso.datetime().optional(),
})

export const propostasDaInstituicao = z.array(propostaNaLista)

export const componenteDaPontuacao = z.object({
  nome: z.string(),
  nota: z.number().int(),
  frase: z.string(),
})

export const propostaDaInstituicao = propostaNaLista.extend({
  itens: z.number().int().positive(),
  validade: z.iso.date(),
  // A frase da proximidade, no lugar da distância em km (SPEC-011, "Contratos e integrações")
  distancia: z.string(),
  necessidade: z.object({
    descricao: z.string(),
    falta: z.number().int().nonnegative(),
    unidade: unidadeDaNecessidade,
  }),
  pontuacao: z.number().int(),
  componentes: z.array(componenteDaPontuacao),
  // Só na aceita e ainda não retirada: o endereço do doador, sem mais nada dele (ADR-018, SPEC-012)
  enderecoDeRetirada: z.string().optional(),
  codigoDeRetirada: z.string().optional(),
})

export function mensagemDoAceite(falta: number): string {
  return `Informe um número de 1 a ${falta}.`
}

// O teto é o que falta na necessidade: o web monta o schema com ele, e a api confere com o do banco
export function aceiteDaProposta(falta: number) {
  const mensagem = mensagemDoAceite(falta)
  return z.object({
    atendido: z.coerce
      .number({ error: mensagem })
      .int({ error: mensagem })
      .min(1, { error: mensagem })
      .max(falta, { error: mensagem }),
  })
}

// A api só sabe quanto falta depois de ler a necessidade: o service confere o valor e responde com a
// mesma mensagem do web também para vazio ou texto (CA-9)
export const corpoDoAceite = z.object({ atendido: z.unknown() })

export type SituacaoDaProposta = z.infer<typeof situacaoDaProposta>
export type PropostaNaLista = z.infer<typeof propostaNaLista>
export type PropostaDaInstituicao = z.infer<typeof propostaDaInstituicao>
export type ComponenteDaPontuacao = z.infer<typeof componenteDaPontuacao>
export type CorpoDoAceite = z.infer<typeof corpoDoAceite>
