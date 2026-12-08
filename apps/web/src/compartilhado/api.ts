import { respostaDeErro, traceId as formatoDoTraceId } from '@elos/contratos'
import axios, { AxiosHeaders, isAxiosError, isCancel } from 'axios'
import type { z } from 'zod'

const MENSAGEM_SEM_DETALHE = 'Não foi possível falar com o serviço agora.'

// Erro que a tela pode mostrar: a mensagem é para quem usa, e o traceId vai no "Código para o
// suporte" (ADR-014). Status 0 quando a resposta nem chegou (sem rede, api fora)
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

// Sempre no mesmo domínio, para o cookie de sessão valer (ADR-012): no desenvolvimento o proxy do
// Vite encaminha /api para a api; na imagem, quem encaminha é o nginx da borda (ADR-010)
export const clienteHttp = axios.create({ baseURL: '/api', withCredentials: true })

function paraErroDaApi(erro: unknown): unknown {
  // O cancelamento vem do TanStack Query, quando a tela não precisa mais da resposta
  if (!isAxiosError(erro) || isCancel(erro)) return erro

  const resposta = erro.response
  if (!resposta) return new ErroDaApi(0, MENSAGEM_SEM_DETALHE)

  const corpo = respostaDeErro.safeParse(resposta.data)
  if (corpo.success) return new ErroDaApi(resposta.status, corpo.data.mensagem, corpo.data.traceId)

  // Sem o corpo da api (erro na borda, por exemplo), o trace id ainda pode vir no header. O Axios
  // entrega os headers como AxiosHeaders, que lê o nome sem diferenciar maiúsculas
  const { headers } = resposta
  const doHeader = formatoDoTraceId.safeParse(
    headers instanceof AxiosHeaders ? headers.get('X-Trace-Id') : undefined,
  )
  return new ErroDaApi(
    resposta.status,
    MENSAGEM_SEM_DETALHE,
    doHeader.success ? doHeader.data : undefined,
  )
}

// PENDENTE: num 401, renovar a sessão uma vez antes de mandar para o login (ADR-012, ADR-013)
clienteHttp.interceptors.response.use(undefined, (erro: unknown) =>
  Promise.reject(paraErroDaApi(erro)),
)

type Opcoes = { signal?: AbortSignal }

// Toda resposta da api é conferida contra o schema de @elos/contratos antes de chegar à tela
export async function buscar<T>(
  caminho: string,
  schema: z.ZodType<T>,
  opcoes: Opcoes = {},
): Promise<T> {
  const resposta = await clienteHttp.get<unknown>(caminho, { signal: opcoes.signal })
  return schema.parse(resposta.data)
}

export async function enviar<T>(caminho: string, corpo: unknown, schema: z.ZodType<T>): Promise<T> {
  const resposta = await clienteHttp.post<unknown>(caminho, corpo)
  return schema.parse(resposta.data)
}
