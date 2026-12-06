import { respostaDeErro, traceId as formatoDoTraceId } from '@prato-cheio/contratos'
import type { z } from 'zod'

// Sempre no mesmo domínio, para o cookie de sessão valer (ADR-012): no desenvolvimento o proxy do
// Vite encaminha /api para a api; na imagem, quem encaminha é o nginx da borda (ADR-010)
const PREFIXO_DA_API = '/api'

const MENSAGEM_SEM_DETALHE = 'Não foi possível falar com o serviço agora.'

// Erro que a tela pode mostrar: a mensagem é para quem usa, e o traceId vai no "Código para o
// suporte" (ADR-014)
export class ErroDaApi extends Error {
  readonly status: number
  readonly traceId?: string

  constructor(status: number, mensagem: string, traceId?: string) {
    super(mensagem)
    this.name = 'ErroDaApi'
    this.status = status
    this.traceId = traceId
  }
}

async function erroDaResposta(resposta: Response): Promise<ErroDaApi> {
  const corpo = respostaDeErro.safeParse(await resposta.json().catch(() => null))
  if (corpo.success) return new ErroDaApi(resposta.status, corpo.data.mensagem, corpo.data.traceId)

  // Sem o corpo da api (erro na borda, por exemplo), o trace id ainda pode vir no header
  const doHeader = formatoDoTraceId.safeParse(resposta.headers.get('X-Trace-Id'))
  return new ErroDaApi(
    resposta.status,
    MENSAGEM_SEM_DETALHE,
    doHeader.success ? doHeader.data : undefined,
  )
}

// Toda resposta da api é conferida contra o schema de @prato-cheio/contratos antes de chegar à tela
export async function buscar<T>(caminho: string, schema: z.ZodType<T>): Promise<T> {
  const resposta = await fetch(`${PREFIXO_DA_API}${caminho}`)
  if (!resposta.ok) throw await erroDaResposta(resposta)
  return schema.parse(await resposta.json())
}
