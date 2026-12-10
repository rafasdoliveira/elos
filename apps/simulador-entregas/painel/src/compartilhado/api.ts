import { respostaDeErro } from '@elos/contratos'
import axios, { isAxiosError, isCancel } from 'axios'
import type { z } from 'zod'

const MENSAGEM_SEM_DETALHE = 'Não foi possível falar com o simulador agora.'

// Erro que a tela pode mostrar: a mensagem já vem escrita para quem usa. Status 0 quando a resposta
// nem chegou (sem rede, simulador fora)
export class ErroDaApi extends Error {
  readonly status: number

  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.name = 'ErroDaApi'
    this.status = status
  }
}

// No mesmo endereço do painel, para o cookie da sessão valer: no desenvolvimento, o proxy do Vite
// encaminha /operador ao simulador (SPEC-024)
export const clienteHttp = axios.create({ baseURL: '/operador', withCredentials: true })

clienteHttp.interceptors.response.use(undefined, (erro: unknown) => {
  if (!isAxiosError(erro) || isCancel(erro)) throw erro
  const resposta = erro.response
  if (!resposta) throw new ErroDaApi(0, MENSAGEM_SEM_DETALHE)
  const corpo = respostaDeErro.safeParse(resposta.data)
  throw new ErroDaApi(resposta.status, corpo.success ? corpo.data.mensagem : MENSAGEM_SEM_DETALHE)
})

export function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDaApi) return erro.message
  return 'Não foi possível concluir agora. Tente de novo em alguns minutos.'
}

// Toda resposta é conferida contra o schema de @elos/contratos antes de chegar à tela
export async function buscar<T>(
  caminho: string,
  schema: z.ZodType<T>,
  opcoes: { signal?: AbortSignal } = {},
): Promise<T> {
  const resposta = await clienteHttp.get<unknown>(caminho, { signal: opcoes.signal })
  return schema.parse(resposta.data)
}

export async function enviar<T>(caminho: string, corpo: unknown, schema: z.ZodType<T>): Promise<T> {
  const resposta = await clienteHttp.post<unknown>(caminho, corpo)
  return schema.parse(resposta.data)
}

export async function apagar(caminho: string): Promise<void> {
  await clienteHttp.delete(caminho)
}

export async function trocar(caminho: string, corpo: unknown): Promise<void> {
  await clienteHttp.put(caminho, corpo)
}
