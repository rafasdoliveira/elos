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

// A mensagem da api já vem escrita para quem usa; o resto vira uma mensagem genérica
export function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDaApi) return erro.message
  return 'Não foi possível concluir agora. Tente de novo em alguns minutos.'
}

declare module 'axios' {
  interface AxiosRequestConfig {
    // Marca a repetição depois da renovação, para um segundo 401 não renovar de novo
    sessaoRenovada?: boolean
  }
}

// As rotas de /auth respondem 401 por outros motivos (senha errada, link vencido); só a consulta da
// sessão e o sair dependem do cookie acesso
function renovaNoErro(url: string | undefined): boolean {
  return !url?.startsWith('/auth/') || url === '/auth/sessao' || url === '/auth/sair'
}

let aoTerminarSessao: (() => void) | undefined

// Quem monta o app (main.tsx) diz o que fazer quando a sessão termina: levar ao /entrar com o aviso
export function definirAoTerminarSessao(acao: (() => void) | undefined): void {
  aoTerminarSessao = acao
}

// Uma renovação de cada vez, inclusive entre abas: duas com o mesmo cookie contam como reuso do
// token, e a api encerra a sessão em todos os aparelhos (ADR-012). A trava do navegador faz a outra
// aba esperar; quando ela renova, o cookie já é o novo, que as abas compartilham
const TRAVA_DA_RENOVACAO = 'elos-renovacao-da-sessao'

function comTravaEntreAbas<T>(acao: () => Promise<T>): Promise<T> {
  const travas = (globalThis.navigator as Navigator | undefined)?.locks
  return travas ? travas.request(TRAVA_DA_RENOVACAO, acao) : acao()
}

type Renovacao = { promessa: Promise<unknown>; avisou: boolean }

let renovacaoEmAndamento: Renovacao | undefined

function renovarUmaVez(): Renovacao {
  if (renovacaoEmAndamento) return renovacaoEmAndamento
  const renovacao: Renovacao = {
    avisou: false,
    promessa: comTravaEntreAbas(() => clienteHttp.post('/auth/renovar')).finally(() => {
      renovacaoEmAndamento = undefined
    }),
  }
  renovacaoEmAndamento = renovacao
  return renovacao
}

clienteHttp.interceptors.response.use(undefined, async (erro: unknown) => {
  const config = isAxiosError(erro) ? erro.config : undefined
  const podeRenovar =
    isAxiosError(erro) &&
    erro.response?.status === 401 &&
    config !== undefined &&
    !config.sessaoRenovada &&
    renovaNoErro(config.url)
  if (!podeRenovar) throw paraErroDaApi(erro)

  const renovacao = renovarUmaVez()
  try {
    await renovacao.promessa
  } catch (falha) {
    // Só o 401 da renovação quer dizer que a sessão acabou; rede fora ou 5xx não deslogam. A consulta
    // da sessão não avisa: ela só responde que não há sessão. E o aviso sai uma vez por renovação
    const sessaoAcabou = falha instanceof ErroDaApi && falha.status === 401
    if (sessaoAcabou && config.url !== '/auth/sessao' && !renovacao.avisou) {
      renovacao.avisou = true
      aoTerminarSessao?.()
    }
    throw paraErroDaApi(erro)
  }
  return clienteHttp.request({ ...config, sessaoRenovada: true })
})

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

export async function substituir<T>(
  caminho: string,
  corpo: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const resposta = await clienteHttp.put<unknown>(caminho, corpo)
  return schema.parse(resposta.data)
}

// Para as rotas que respondem 202 ou 204, sem corpo
export async function enviarSemResposta(caminho: string, corpo: unknown): Promise<void> {
  await clienteHttp.post(caminho, corpo)
}
