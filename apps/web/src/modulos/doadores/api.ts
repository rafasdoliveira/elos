import {
  respostaDaConsultaDoCnpj,
  respostaDoCadastroDeDoador,
  type CadastroDeDoador,
  type RespostaDaConsultaDoCnpj,
  type RespostaDoCadastroDeDoador,
} from '@elos/contratos'

import { buscar, enviar } from '@/compartilhado/api'

// Rotas públicas da SPEC-001: quem se cadastra ainda não tem conta

export function consultarCnpj(cnpj: string): Promise<RespostaDaConsultaDoCnpj> {
  return buscar(`/cnpj/${encodeURIComponent(cnpj)}`, respostaDaConsultaDoCnpj)
}

export function cadastrarDoador(dados: CadastroDeDoador): Promise<RespostaDoCadastroDeDoador> {
  return enviar('/doadores', dados, respostaDoCadastroDeDoador)
}
