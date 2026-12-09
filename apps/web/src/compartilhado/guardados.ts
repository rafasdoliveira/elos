import { onlineManager, type UseQueryResult } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'

import { ErroDaApi } from './api'

// O que o app guarda no aparelho para consultar sem conexão (ADR-029, SPEC-018). Só as chaves
// desta lista: nada de mensagens, cadastro ou token. Vale 24 horas e some ao sair da conta
const PREFIXO = 'elos:'
const VALIDADE_MS = 24 * 60 * 60 * 1000

export type ChaveGuardada =
  'propostas' | 'ofertas' | `necessidades:${string}` | `retirada:${string}`

export type Guardado<T> = { em: string; dados: T }

// Armazenamento cheio ou bloqueado (navegação privada) não pode derrubar a tela
function armazenamento(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export function guardar<T>(chave: ChaveGuardada, dados: T, em = new Date()): void {
  try {
    armazenamento()?.setItem(PREFIXO + chave, JSON.stringify({ em: em.toISOString(), dados }))
  } catch {
    // sem espaço: o app continua, só sem a cópia para quando faltar conexão
  }
}

export function lerGuardado<T>(chave: ChaveGuardada, agora = Date.now()): Guardado<T> | null {
  const bruto = armazenamento()?.getItem(PREFIXO + chave)
  if (!bruto) return null
  try {
    const guardado = JSON.parse(bruto) as Guardado<T>
    if (agora - Date.parse(guardado.em) <= VALIDADE_MS) return guardado
  } catch {
    // cópia corrompida: vai para o lixo como a vencida
  }
  apagarGuardado(chave)
  return null
}

export function apagarGuardado(chave: ChaveGuardada): void {
  armazenamento()?.removeItem(PREFIXO + chave)
}

export function apagarTudoGuardado(): void {
  const local = armazenamento()
  if (!local) return
  const chaves = Array.from({ length: local.length }, (_, i) => local.key(i))
  for (const chave of chaves) if (chave?.startsWith(PREFIXO)) local.removeItem(chave)
}

// Pedido que não chegou à api (status 0): o celular diz que tem sinal, mas a rede não responde
export function ehFalhaDeRede(erro: unknown): boolean {
  return erro instanceof ErroDaApi && erro.status === 0
}

// O onlineManager do TanStack Query começa como conectado e só muda com os eventos online e
// offline: quem abre o app já sem sinal não dispara nenhum. Chamada uma vez no main.tsx
export function lerConexaoDoNavegador(): void {
  onlineManager.setOnline(navigator.onLine)
}

// O onlineManager do TanStack Query já ouve os eventos online e offline do navegador e pausa as
// consultas sem conexão: a tela usa a mesma fonte para não divergir dele
function assinar(aoMudar: () => void) {
  return onlineManager.subscribe(aoMudar)
}

export function useConectado(): boolean {
  return useSyncExternalStore(
    assinar,
    () => onlineManager.isOnline(),
    () => true,
  )
}

export type SemConexao<T> = { dados: T; em: string } | { dados: undefined; em: undefined }

// Guarda a resposta de cada consulta bem-sucedida, com a hora em que ela chegou. Sem conexão,
// ou quando a api não responde, devolve a cópia guardada (ou vazio, se não há uma de menos de 24
// horas); com conexão, null, e a tela segue a consulta normal
export function useGuardadoSemConexao<T>(
  chave: ChaveGuardada,
  consulta: UseQueryResult<T>,
): SemConexao<T> | null {
  const conectado = useConectado()
  const { isSuccess, data, dataUpdatedAt } = consulta
  useEffect(() => {
    if (isSuccess) guardar(chave, data, new Date(dataUpdatedAt))
  }, [chave, isSuccess, data, dataUpdatedAt])
  if (conectado && !ehFalhaDeRede(consulta.error)) return null
  const guardado = lerGuardado<T>(chave)
  return guardado ?? { dados: undefined, em: undefined }
}
