import type { z } from 'zod'

// Sempre no mesmo domínio, para o cookie de sessão valer (ADR-012): no desenvolvimento o proxy do
// Vite encaminha /api para a api; na imagem, quem encaminha é o nginx da borda (ADR-010)
const PREFIXO_DA_API = '/api'

// Toda resposta da api é conferida contra o schema de @prato-cheio/contratos antes de chegar à tela
export async function buscar<T>(caminho: string, schema: z.ZodType<T>): Promise<T> {
  const resposta = await fetch(`${PREFIXO_DA_API}${caminho}`)
  if (!resposta.ok) throw new Error(`A api respondeu ${resposta.status} em ${caminho}`)
  return schema.parse(await resposta.json())
}
