import type { z } from 'zod'

const ENDERECO_DA_API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

// Toda resposta da api é conferida contra o schema de @prato-cheio/contratos antes de chegar à tela
export async function buscar<T>(caminho: string, schema: z.ZodType<T>): Promise<T> {
  const resposta = await fetch(`${ENDERECO_DA_API}${caminho}`)
  if (!resposta.ok) throw new Error(`A api respondeu ${resposta.status} em ${caminho}`)
  return schema.parse(await resposta.json())
}
