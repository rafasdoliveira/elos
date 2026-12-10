import { metrics, type Counter } from '@opentelemetry/api'
import { CATEGORIAS_POR_FRENTE, categoriaDaOferta, type FrenteDeAtuacao } from '@elos/contratos'

import { FRENTE_NO_BANCO } from '../frentes.js'

// Métricas de negócio (ADR-024). Sem o SDK iniciado (desenvolvimento e testes), o Meter é o
// de no-op da API do OpenTelemetry: contar não faz nada e não quebra

// Labels permitidas pelo ADR-024. Id de conta, oferta, necessidade ou conexão, código, CNPJ, nome,
// e-mail, endereço e IP nunca viram label: revelariam quem doa para quem (ADR-008) e explodiriam
// o número de séries
export const LABELS_PERMITIDAS = [
  'ambiente',
  'servico',
  'rota',
  'metodo',
  'status',
  'categoria',
  'frente',
  'situacao',
  'veiculo',
  'resultado',
] as const

export type Label = (typeof LABELS_PERMITIDAS)[number]
export type Labels = Partial<Record<Label, string>>

// O nome vira prato_cheio_<nome>_total no Prometheus
const DESCRICOES = {
  ofertas_publicadas: 'Ofertas publicadas pelos doadores',
  necessidades_criadas: 'Necessidades registradas pelas instituições',
  conexoes_criadas: 'Propostas criadas pela rodada da conexão',
  propostas_respondidas: 'Propostas por desfecho: aceita, recusada ou expirada',
  doacoes_concluidas: 'Doações concluídas pela retirada com o código',
  cadastros_decididos: 'Cadastros aprovados ou recusados',
} as const

export type Metrica = keyof typeof DESCRICOES

// Sem cache: o Meter global muda quando o SDK sobe, e um contador guardado antes dele ficaria preso
// ao de no-op. O SDK devolve o mesmo instrumento para o mesmo nome
function contador(nome: Metrica): Counter {
  return metrics
    .getMeter('elos-api')
    .createCounter(`prato_cheio_${nome}`, { description: DESCRICOES[nome] })
}

// Só as labels da lista seguem: qualquer outra é descartada, mesmo que chegue por engano
export function labelsPermitidas(labels: Record<string, string>): Labels {
  return Object.fromEntries(
    Object.entries(labels).filter(([label]) =>
      (LABELS_PERMITIDAS as readonly string[]).includes(label),
    ),
  )
}

export function contar(nome: Metrica, labels: Labels = {}): void {
  contador(nome).add(1, labelsPermitidas(labels))
}

// Cada série com 0 logo que a api sobe. Sem isso, a série nasce no primeiro evento já valendo 1, e
// o increase() do Prometheus não conta esse 1: como a api é recriada a cada deploy, quase todo
// evento da homologação sumia dos painéis (#240). Os valores são os que os módulos passam ao contar
export function zerarContadores(): void {
  const categorias = categoriaDaOferta.options
  const zerar = (nome: Metrica, labels: Labels) => contador(nome).add(0, labels)
  for (const categoria of categorias) {
    zerar('ofertas_publicadas', { categoria })
    zerar('conexoes_criadas', { categoria })
    zerar('doacoes_concluidas', { categoria })
  }
  for (const [frente, aceitas] of Object.entries(CATEGORIAS_POR_FRENTE)) {
    for (const categoria of aceitas) {
      zerar('necessidades_criadas', {
        categoria,
        frente: FRENTE_NO_BANCO[frente as FrenteDeAtuacao],
      })
    }
  }
  for (const situacao of ['aceita', 'recusada', 'expirada']) {
    zerar('propostas_respondidas', { situacao })
  }
  for (const resultado of ['aprovado', 'recusado']) {
    zerar('cadastros_decididos', { resultado })
  }
}
