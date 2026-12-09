import { HttpStatus, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  MENSAGEM_DO_PROVEDOR_FORA,
  respostaDaCotacao,
  respostaDeErro,
  respostaDoPedidoDeEntrega,
  type NovoPedidoDeEntrega,
  type PedidoDeCotacao,
  type RespostaDaCotacao,
  type RespostaDoPedidoDeEntrega,
} from '@elos/contratos'

import { ErroDaApi } from '../../compartilhado/erros/erro-da-api.js'

const TEMPO_LIMITE_MS = 10_000

// Os schemas dos contratos, sem o serviço depender do zod direto
type Schema<T> = { safeParse(dados: unknown): { success: true; data: T } | { success: false } }

// Cliente HTTP da API do provedor simulado (SPEC-017). Os erros 4xx dele (cotação vencida, CEP fora
// da cotação) passam adiante com o mesmo status e a mesma mensagem; o resto vira 502
@Injectable()
export class Simulador {
  private readonly url: string
  private readonly chave: string

  constructor(config: ConfigService) {
    this.url = config.getOrThrow<string>('SIMULADOR_URL')
    this.chave = config.getOrThrow<string>('SIMULADOR_CHAVE_DE_API')
  }

  cotar(corpo: PedidoDeCotacao): Promise<RespostaDaCotacao> {
    return this.chamar('POST', '/cotacoes', respostaDaCotacao, corpo)
  }

  pedir(corpo: NovoPedidoDeEntrega): Promise<RespostaDoPedidoDeEntrega> {
    return this.chamar('POST', '/pedidos', respostaDoPedidoDeEntrega, corpo)
  }

  consultar(id: string): Promise<RespostaDoPedidoDeEntrega> {
    return this.chamar('GET', `/pedidos/${encodeURIComponent(id)}`, respostaDoPedidoDeEntrega)
  }

  private async chamar<T>(
    metodo: string,
    caminho: string,
    schema: Schema<T>,
    corpo?: unknown,
  ): Promise<T> {
    let resposta: Response
    try {
      resposta = await fetch(new URL(caminho, this.url), {
        method: metodo,
        headers: { authorization: `Bearer ${this.chave}`, 'content-type': 'application/json' },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      })
    } catch {
      throw new ErroDaApi(HttpStatus.BAD_GATEWAY, MENSAGEM_DO_PROVEDOR_FORA)
    }
    const dados: unknown = await resposta.json().catch(() => undefined)
    if (resposta.ok) {
      const lido = schema.safeParse(dados)
      if (lido.success) return lido.data
      throw new ErroDaApi(HttpStatus.BAD_GATEWAY, MENSAGEM_DO_PROVEDOR_FORA)
    }
    const erro = respostaDeErro.safeParse(dados)
    if (
      resposta.status >= 400 &&
      resposta.status < 500 &&
      resposta.status !== 401 &&
      erro.success
    ) {
      throw new ErroDaApi(resposta.status, erro.data.mensagem)
    }
    throw new ErroDaApi(HttpStatus.BAD_GATEWAY, MENSAGEM_DO_PROVEDOR_FORA)
  }
}
