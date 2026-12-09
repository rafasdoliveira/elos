// Pares de [dígitos iguais no começo dos CEPs, km], do mais parecido ao menos (SPEC-017)
const KM_POR_DIGITOS_IGUAIS = [
  [8, 1],
  [5, 3],
  [4, 6],
  [3, 12],
  [2, 25],
]
const KM_DOS_CEPS_DIFERENTES = 50

function digitosIguaisNoComeco(a: string, b: string): number {
  let iguais = 0
  while (iguais < a.length && a[iguais] === b[iguais]) iguais++
  return iguais
}

// Fictícia, mas sempre a mesma para o mesmo par de CEPs, nos dois sentidos. Em décimos de km
export function distanciaEmDecimos(cepDeColeta: string, cepDeEntrega: string): number {
  const iguais = digitosIguaisNoComeco(cepDeColeta, cepDeEntrega)
  const faixa = KM_POR_DIGITOS_IGUAIS.find(([minimo]) => iguais >= minimo)
  const km = faixa ? faixa[1] : KM_DOS_CEPS_DIFERENTES
  const soma = Array.from(cepDeColeta + cepDeEntrega).reduce(
    (total, digito) => total + Number(digito),
    0,
  )
  return km * 10 + (soma % 10)
}

export function valorEmCentavos(
  tarifa: { baseEmCentavos: number; porKmEmCentavos: number },
  decimos: number,
): number {
  return tarifa.baseEmCentavos + Math.round((tarifa.porKmEmCentavos * decimos) / 10)
}
