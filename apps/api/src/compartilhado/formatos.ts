// Regras de formato usadas por mais de um módulo (ofertas e necessidades)

// Um id fora do formato faria o PostgreSQL recusar a consulta com erro 500
export const FORMATO_DE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Um dia em Fortaleza (AAAA-MM-DD) é gravado como a meia-noite UTC dele (SPEC-007 e SPEC-006)
export function inicioDoDia(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`)
}
