import { z } from 'zod'

import {
  ateCaracteres,
  cadastroDeDoador,
  LIMITES_DO_CADASTRO,
  respostaDoCadastroDeDoador,
} from './doadores.js'

// Cadastro da instituição (SPEC-004)

const OBRIGATORIO = 'Campo obrigatório.'

export const MENSAGEM_DE_NATUREZA_RECUSADA =
  'Este CNPJ não é de associação, fundação ou organização religiosa. Só essas entidades sem fins lucrativos podem se cadastrar como instituição.'

// Códigos da Receita Federal (grupo 3, sem fins lucrativos) que o ADR-021 aceita; os demais do grupo
// ficam de fora de propósito (SPEC-004, "Riscos e perguntas")
export const NATUREZAS_JURIDICAS_ACEITAS: Readonly<Record<string, string>> = {
  '3069': 'Fundação Privada',
  '3204': 'Estabelecimento, no Brasil, de Fundação ou Associação Estrangeiras',
  '3220': 'Organização Religiosa',
  '3301': 'Organização Social (OS)',
  '3999': 'Associação Privada',
}

export function naturezaAceita(codigo: string): boolean {
  return Object.hasOwn(NATUREZAS_JURIDICAS_ACEITAS, codigo)
}

export const frenteDeAtuacao = z.enum(['alimentacao', 'saude', 'assistencia-social'], {
  error: OBRIGATORIO,
})

function opcional(maximo: number) {
  return z.string().max(maximo, ateCaracteres(maximo)).optional()
}

// Na frente de saúde, o responsável técnico é obrigatório para receber medicamentos (ADR-020). Nas
// outras frentes, os campos são aceitos e descartados pela api (CA-13)
export const cadastroDeInstituicao = cadastroDeDoador
  .extend({
    frente: frenteDeAtuacao,
    responsavelTecnico: opcional(LIMITES_DO_CADASTRO.responsavelTecnico),
    registroNoConselho: opcional(LIMITES_DO_CADASTRO.registroNoConselho),
  })
  .superRefine((cadastro, contexto) => {
    if (cadastro.frente !== 'saude') return
    for (const campo of ['responsavelTecnico', 'registroNoConselho'] as const) {
      if (!cadastro[campo]?.trim()) {
        contexto.addIssue({ code: 'custom', path: [campo], message: OBRIGATORIO })
      }
    }
  })

// Mesma resposta do cadastro do doador: razão social e situação da consulta (CA-15 e CA-22)
export const respostaDoCadastroDeInstituicao = respostaDoCadastroDeDoador

export type FrenteDeAtuacao = z.infer<typeof frenteDeAtuacao>
export type CadastroDeInstituicao = z.infer<typeof cadastroDeInstituicao>
export type RespostaDoCadastroDeInstituicao = z.infer<typeof respostaDoCadastroDeInstituicao>
