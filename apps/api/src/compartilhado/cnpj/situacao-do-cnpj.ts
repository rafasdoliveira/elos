import type { PrismaService } from '../prisma/prisma.service.js'
import type { ResultadoDaConsulta } from './consulta-de-cnpj.js'

// Regras da consulta do CNPJ usadas pelo cadastro do doador (SPEC-001) e da instituição (SPEC-004)

export const MENSAGEM_DE_CNPJ_JA_CADASTRADO =
  'Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.'
export const MENSAGEM_DE_EMAIL_EM_USO =
  'Não foi possível usar este e-mail. Se ele já tem conta, entre ou recupere a senha.'
export const MENSAGEM_DE_CNPJ_INEXISTENTE =
  'Não encontramos este CNPJ na Receita Federal. Confira os números.'

export function mensagemDeCnpjInativo(situacao: string): string {
  return `Este CNPJ está ${situacao.toLowerCase()} na Receita Federal. Só CNPJ ativo pode se cadastrar.`
}

export type CnpjEncontrado = Extract<ResultadoDaConsulta, { tipo: 'encontrado' }>

// Devolve o resultado só quando o CNPJ está ativo, para o chamador usar os dados da consulta
export function ativo(consulta: ResultadoDaConsulta): CnpjEncontrado | null {
  return consulta.tipo === 'encontrado' && consulta.situacao.toUpperCase() === 'ATIVA'
    ? consulta
    : null
}

export function motivoDaRecusa(consulta: ResultadoDaConsulta): string | null {
  if (consulta.tipo === 'inexistente') return 'CNPJ inexistente na Receita Federal'
  if (consulta.tipo === 'encontrado' && !ativo(consulta)) {
    return `CNPJ ${consulta.situacao.toLowerCase()} na Receita Federal`
  }
  return null
}

// Um CNPJ tem um cadastro só, de doador ou de instituição (ADR-021; SPEC-004, CA-8 e CA-9)
export async function cnpjJaCadastrado(prisma: PrismaService, cnpj: string): Promise<boolean> {
  const [doador, instituicao] = await Promise.all([
    prisma.doador.findUnique({ where: { cnpj }, select: { id: true } }),
    prisma.instituicao.findUnique({ where: { cnpj }, select: { id: true } }),
  ])
  return doador !== null || instituicao !== null
}

export function erroDeUnicidade(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && 'code' in erro && erro.code === 'P2002'
}
