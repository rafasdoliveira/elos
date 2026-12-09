import {
  MINIMO_DA_AGREGACAO,
  arredondarKg,
  type CategoriaDaOferta,
  type PeriodoDaPlataforma,
  type PeriodoDoDoador,
} from '@elos/contratos'

// Uma oferta concluída, já com o mês da retirada em Fortaleza ("AAAA-MM")
export interface DoacaoConcluida {
  doadorId: string
  instituicaoId: string
  categoria: CategoriaDaOferta
  kg: number
  mes: string
}

function kgPorCategoria(doacoes: DoacaoConcluida[]): Map<CategoriaDaOferta, DoacaoConcluida[]> {
  const grupos = new Map<CategoriaDaOferta, DoacaoConcluida[]>()
  for (const doacao of doacoes) {
    grupos.set(doacao.categoria, [...(grupos.get(doacao.categoria) ?? []), doacao])
  }
  return grupos
}

function somaKg(doacoes: DoacaoConcluida[]): number {
  return arredondarKg(doacoes.reduce((soma, doacao) => soma + doacao.kg, 0))
}

function temOMinimo(doacoes: DoacaoConcluida[]): boolean {
  return (
    new Set(doacoes.map((d) => d.instituicaoId)).size >= MINIMO_DA_AGREGACAO &&
    new Set(doacoes.map((d) => d.doadorId)).size >= MINIMO_DA_AGREGACAO
  )
}

// O período e cada categoria só mostram números com 5 instituições e 5 doadores (ADR-028; CA-2 a CA-4)
export function periodoDaPlataforma(doacoes: DoacaoConcluida[]): PeriodoDaPlataforma {
  if (!temOMinimo(doacoes)) return { emFormacao: true }
  return {
    emFormacao: false,
    doacoes: doacoes.length,
    instituicoes: new Set(doacoes.map((d) => d.instituicaoId)).size,
    doadores: new Set(doacoes.map((d) => d.doadorId)).size,
    categorias: [...kgPorCategoria(doacoes)].map(([categoria, daCategoria]) =>
      temOMinimo(daCategoria) ? { categoria, kg: somaKg(daCategoria) } : { categoria },
    ),
  }
}

// Os números do próprio doador, sem agregação mínima (SPEC-015)
export function periodoDoDoador(doacoes: DoacaoConcluida[]): PeriodoDoDoador {
  return {
    doacoes: doacoes.length,
    categorias: [...kgPorCategoria(doacoes)].map(([categoria, daCategoria]) => ({
      categoria,
      kg: somaKg(daCategoria),
    })),
  }
}
