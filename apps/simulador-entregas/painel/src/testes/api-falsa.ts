import {
  AxiosError,
  AxiosHeaders,
  CanceledError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'

import { clienteHttp } from '@/compartilhado/api'

// A fronteira falsificada nos testes é o adaptador do Axios, o ponto em que a requisição sairia
// para a rede: interceptores, transformação do JSON e validação do status rodam de verdade
const adaptadorOriginal = clienteHttp.defaults.adapter

type Resposta = { status?: number; corpo?: unknown; headers?: Record<string, string> }

function montar(config: InternalAxiosRequestConfig, resposta: Resposta): AxiosResponse {
  const { status = 200, corpo = '', headers = {} } = resposta
  const resultado: AxiosResponse = {
    // A rede entrega texto; o Axios converte o JSON depois do adaptador
    data: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
    status,
    statusText: '',
    headers: AxiosHeaders.from(headers),
    config,
    request: {},
  }
  if (config.validateStatus?.(status) ?? true) return resultado
  throw new AxiosError(`Status ${status}`, AxiosError.ERR_BAD_RESPONSE, config, {}, resultado)
}

// Cada chamada à api recebe a próxima resposta da lista; a última se repete
export function responder(...respostas: Resposta[]) {
  const adaptador = vi.fn<AxiosAdapter>((config) => {
    const indice = Math.min(adaptador.mock.calls.length - 1, respostas.length - 1)
    return Promise.resolve().then(() => montar(config, respostas[indice] ?? {}))
  })
  clienteHttp.defaults.adapter = adaptador
  return adaptador
}

// Responde conforme o método e a rota ("POST /auth/entrar"): cada chamada recebe a próxima resposta
// da lista dela, e a última se repete. Rota fora do mapa responde 404
export function rotear(mapa: Record<string, Resposta[]>) {
  const chamadas = new Map<string, number>()
  const adaptador = vi.fn<AxiosAdapter>((config) => {
    const chave = `${(config.method ?? 'get').toUpperCase()} ${config.url ?? ''}`
    const respostas = mapa[chave] ?? [{ status: 404 }]
    const vez = chamadas.get(chave) ?? 0
    chamadas.set(chave, vez + 1)
    const resposta = respostas[Math.min(vez, respostas.length - 1)] ?? {}
    return Promise.resolve().then(() => montar(config, resposta))
  })
  clienteHttp.defaults.adapter = adaptador
  return adaptador
}

export function chamadasA(adaptador: ReturnType<typeof rotear>, chave: string): number {
  return adaptador.mock.calls.filter(
    ([config]) => `${(config.method ?? 'get').toUpperCase()} ${config.url ?? ''}` === chave,
  ).length
}

export function falharSemResposta() {
  const adaptador = vi.fn<AxiosAdapter>((config) =>
    Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {})),
  )
  clienteHttp.defaults.adapter = adaptador
  return adaptador
}

// Como o Axios rejeita quando o sinal da requisição é abortado (o TanStack Query aborta a consulta
// que a tela não espera mais)
export function cancelar() {
  const adaptador = vi.fn<AxiosAdapter>((config) =>
    Promise.reject(new CanceledError(undefined, undefined, config)),
  )
  clienteHttp.defaults.adapter = adaptador
  return adaptador
}

export function restaurarApi() {
  clienteHttp.defaults.adapter = adaptadorOriginal
}
