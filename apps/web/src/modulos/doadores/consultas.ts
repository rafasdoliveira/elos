import { useMutation } from '@tanstack/react-query'

import { cadastrarDoador, consultarCnpj } from './api'

// A consulta do CNPJ é uma mutação: sai só quando a pessoa clica em "Consultar", e o resultado vale
// para o CNPJ consultado (a tela confere se ele ainda é o do campo)
export function useConsultarCnpj() {
  return useMutation({ mutationFn: consultarCnpj })
}

export function useCadastrarDoador() {
  return useMutation({ mutationFn: cadastrarDoador })
}
