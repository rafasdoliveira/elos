import { metrics } from '@opentelemetry/api'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'

import { contar, labelsPermitidas } from './metricas.js'

// Um MeterProvider de verdade, guardando em memória: prova o que sai, e não a chamada ao SDK
async function medir(acao: () => void) {
  const exportador = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE)
  const leitor = new PeriodicExportingMetricReader({
    exporter: exportador,
    exportIntervalMillis: 60_000,
  })
  const provedor = new MeterProvider({ readers: [leitor] })
  metrics.setGlobalMeterProvider(provedor)
  acao()
  await leitor.forceFlush()
  const pontos = exportador
    .getMetrics()
    .flatMap((r) => r.scopeMetrics.flatMap((s) => s.metrics))
    .flatMap((m) => m.dataPoints.map((p) => ({ nome: m.descriptor.name, ...p })))
  await provedor.shutdown()
  metrics.disable()
  return pontos
}

describe('métricas de negócio (ADR-024)', () => {
  it('conta com o prefixo prato_cheio e as labels permitidas', async () => {
    // Act
    const pontos = await medir(() => contar('ofertas_publicadas', { categoria: 'alimentos' }))

    // Assert
    expect(pontos).toEqual([
      expect.objectContaining({
        nome: 'prato_cheio_ofertas_publicadas',
        attributes: { categoria: 'alimentos' },
        value: 1,
      }),
    ])
  })

  it('descarta a label fora da lista, como um id de conta', async () => {
    // Act
    const pontos = await medir(() =>
      contar('propostas_respondidas', {
        situacao: 'aceita',
        contaId: '0f1e2d3c-4b5a-4968-8776-655443322110',
      } as never),
    )

    // Assert
    expect(pontos[0]?.attributes).toEqual({ situacao: 'aceita' })
  })

  it('aceita só as labels da lista do ADR-024', () => {
    // Act
    const labels = labelsPermitidas({
      ambiente: 'producao',
      categoria: 'alimentos',
      email: 'alguem@exemplo.test',
      cnpj: '00000000000100',
      ofertaId: 'x',
    })

    // Assert
    expect(labels).toEqual({ ambiente: 'producao', categoria: 'alimentos' })
  })

  it('sem o SDK iniciado, contar não quebra', () => {
    // Act
    const contarSemSdk = () => contar('cadastros_decididos', { resultado: 'aprovado' })

    // Assert
    expect(contarSemSdk).not.toThrow()
  })
})
