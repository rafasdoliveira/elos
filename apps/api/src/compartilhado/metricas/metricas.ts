import { metrics, type Counter } from '@opentelemetry/api'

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

const contadores = new Map<Metrica, Counter>()

function contador(nome: Metrica): Counter {
  const existente = contadores.get(nome)
  if (existente) return existente
  const novo = metrics
    .getMeter('elos-api')
    .createCounter(`prato_cheio_${nome}`, { description: DESCRICOES[nome] })
  contadores.set(nome, novo)
  return novo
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
