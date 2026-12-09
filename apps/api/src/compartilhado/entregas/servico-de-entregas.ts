import { createHash, timingSafeEqual } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  respostaDaCotacaoDaEntrega,
  respostaDaEntrega,
  type CotacaoDaEntrega,
  type PedidoDaEntrega,
  type RespostaDaCotacaoDaEntrega,
  type RespostaDaEntrega,
} from '@elos/contratos'

const LIMITE_MS = 10_000
const TAMANHO_MINIMO_DO_TOKEN = 32

// A cotação venceu no provedor: a api cota de novo e a instituição confirma o valor novo (CA-8)
export class CotacaoVencida extends Error {}
// O serviço, ou o provedor atrás dele, não respondeu como devia (CA-4)
export class EntregasIndisponivel extends Error {}

type Schema<T> = { safeParse(dados: unknown): { success: true; data: T } | { success: false } }

function resumo(valor: string): Buffer {
  return createHash('sha256').update(valor).digest()
}

// Cliente do serviço de entregas (ADR-018), pela rede interna e com o token de serviço do ambiente.
// Sem ENTREGAS_URL ou ENTREGAS_TOKEN, toda chamada fica indisponível e só a retirada vale
@Injectable()
export class ServicoDeEntregas {
  private readonly url: string | undefined
  private readonly token: string | undefined

  constructor(config: ConfigService) {
    this.url = config.get<string>('ENTREGAS_URL') || undefined
    const token = config.get<string>('ENTREGAS_TOKEN') ?? ''
    this.token = token.length >= TAMANHO_MINIMO_DO_TOKEN ? token : undefined
  }

  cotar(corpo: CotacaoDaEntrega): Promise<RespostaDaCotacaoDaEntrega> {
    return this.chamar('/cotacoes', corpo, respostaDaCotacaoDaEntrega)
  }

  pedir(corpo: PedidoDaEntrega): Promise<RespostaDaEntrega> {
    return this.chamar('/entregas', corpo, respostaDaEntrega)
  }

  // O aviso de evento vem do serviço com o mesmo token (CA-15). Os resumos têm o mesmo tamanho: a
  // comparação não revela o do token nem onde ele difere
  tokenConfere(authorization: string | undefined): boolean {
    if (!this.token) return false
    return timingSafeEqual(resumo(authorization ?? ''), resumo(`Bearer ${this.token}`))
  }

  private async chamar<T>(caminho: string, corpo: unknown, schema: Schema<T>): Promise<T> {
    if (!this.url || !this.token) throw new EntregasIndisponivel()
    let resposta: Response
    try {
      resposta = await fetch(new URL(caminho, this.url), {
        method: 'POST',
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(LIMITE_MS),
      })
    } catch {
      throw new EntregasIndisponivel()
    }
    if (resposta.status === 409) throw new CotacaoVencida()
    if (!resposta.ok) throw new EntregasIndisponivel()
    const lido = schema.safeParse(await resposta.json().catch(() => undefined))
    if (!lido.success) throw new EntregasIndisponivel()
    return lido.data
  }
}
