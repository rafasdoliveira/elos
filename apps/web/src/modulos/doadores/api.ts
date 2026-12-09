import {
  respostaDaConsultaDoCnpj,
  respostaDoCadastroDeDoador,
  type CadastroDeDoador,
  type RespostaDaConsultaDoCnpj,
  type RespostaDoCadastroDeDoador,
} from '@elos/contratos'

import { buscar, enviar } from '@/compartilhado/api'

// Rotas públicas da SPEC-001 e da SPEC-004: quem se cadastra ainda não tem conta

export type TipoDeCadastro = 'doador' | 'instituicao'

// Para instituição, a api confere também a natureza jurídica (SPEC-004, CA-3)
export function consultarCnpj({
  cnpj,
  tipo,
}: {
  cnpj: string
  tipo: TipoDeCadastro
}): Promise<RespostaDaConsultaDoCnpj> {
  const para = tipo === 'instituicao' ? '?para=instituicao' : ''
  return buscar(`/cnpj/${encodeURIComponent(cnpj)}${para}`, respostaDaConsultaDoCnpj)
}

export function cadastrarDoador(dados: CadastroDeDoador): Promise<RespostaDoCadastroDeDoador> {
  return enviar('/doadores', dados, respostaDoCadastroDeDoador)
}
