import { mensagemDaConversa, mensagensDaConversa, type MensagemDaConversa } from '@elos/contratos'

import { buscar, enviar } from '@/compartilhado/api'

// A instituição chega à conversa pela proposta, o doador pela oferta (SPEC-013)
export type LadoDaConversa = { tipo: 'proposta' | 'oferta'; id: string }

function caminho({ tipo, id }: LadoDaConversa): string {
  return `/${tipo === 'proposta' ? 'propostas' : 'ofertas'}/${encodeURIComponent(id)}/mensagens`
}

export function buscarMensagens(
  lado: LadoDaConversa,
  signal?: AbortSignal,
): Promise<MensagemDaConversa[]> {
  return buscar(caminho(lado), mensagensDaConversa, { signal })
}

export function enviarMensagem({
  lado,
  texto,
}: {
  lado: LadoDaConversa
  texto: string
}): Promise<MensagemDaConversa> {
  return enviar(caminho(lado), { texto }, mensagemDaConversa)
}
