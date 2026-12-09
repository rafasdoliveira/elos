import {
  respostaDoCadastroDeInstituicao,
  type CadastroDeInstituicao,
  type RespostaDoCadastroDeInstituicao,
} from '@elos/contratos'

import { enviar } from '@/compartilhado/api'

// Rota pública da SPEC-004: quem se cadastra ainda não tem conta

export function cadastrarInstituicao(
  dados: CadastroDeInstituicao,
): Promise<RespostaDoCadastroDeInstituicao> {
  return enviar('/instituicoes', dados, respostaDoCadastroDeInstituicao)
}
