// Os dados de demonstração apagam e recriam contas: nunca em produção, e só com a senha das contas
// vinda de fora do repositório (#213)
export const DOMINIO_DA_DEMONSTRACAO = '@demonstracao.elos.test'
const TAMANHO_MINIMO_DA_SENHA = 10

export function conferirAmbiente(ambiente: Record<string, string | undefined>): { senha: string } {
  if (ambiente.AMBIENTE === 'producao') {
    throw new Error('Os dados de demonstração não rodam em produção.')
  }
  const senha = ambiente.SENHA_DA_DEMONSTRACAO ?? ''
  if (senha.length < TAMANHO_MINIMO_DA_SENHA) {
    throw new Error(
      `Informe a senha das contas em SENHA_DA_DEMONSTRACAO, com ${TAMANHO_MINIMO_DA_SENHA} caracteres ou mais.`,
    )
  }
  return { senha }
}

// CNPJ fictício com os dígitos verificadores certos, numa faixa (99...) fora dos testes e2e
export function cnpjFicticio(numero: number): string {
  const base = `99${String(numero).padStart(6, '0')}0001`
  const digito = (parcial: string) => {
    const pesos =
      parcial.length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const soma = parcial.split('').reduce((total, d, i) => total + Number(d) * (pesos[i] ?? 0), 0)
    const resto = soma % 11
    return resto < 2 ? '0' : String(11 - resto)
  }
  const primeiro = digito(base)
  return base + primeiro + digito(base + primeiro)
}
