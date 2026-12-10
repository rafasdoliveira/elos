import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express'
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http'
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core'
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg'
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions'

import { zerarContadores } from './metricas.js'

// Ainda "incubating" nas convenções semânticas: o nome fica escrito aqui
const ATTR_DEPLOYMENT_ENVIRONMENT_NAME = 'deployment.environment.name'

export const INTERVALO_DE_EXPORTACAO = 30_000

type Ambiente = Partial<
  Record<'OTEL_EXPORTER_OTLP_ENDPOINT' | 'OTEL_SERVICE_NAME' | 'VERSAO' | 'AMBIENTE', string>
>

// O que identifica o serviço nas métricas (ADR-024); sem o endpoint, nada sobe
export function atributosDoServico(ambiente: Ambiente): Record<string, string> | null {
  if (!ambiente.OTEL_EXPORTER_OTLP_ENDPOINT) return null
  return {
    [ATTR_SERVICE_NAME]: ambiente.OTEL_SERVICE_NAME || 'api',
    [ATTR_SERVICE_VERSION]: ambiente.VERSAO || 'desenvolvimento',
    [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: ambiente.AMBIENTE || 'desenvolvimento',
  }
}

// Só HTTP, Express, NestJS, pg e o runtime do Node; as outras instrumentações automáticas ficam de
// fora, para não pagar o custo delas (ADR-024). Sem traces: o SDK sobe só com o leitor de métricas
export function iniciarTelemetria(ambiente: Ambiente): NodeSDK | null {
  const atributos = atributosDoServico(ambiente)
  if (!atributos) return null
  // Sem isso, o NodeSDK liga sozinho o envio de traces e de logs por OTLP, que o ADR-024 deixa
  // para depois (traces no Tempo) e que o Alloy não teria onde guardar
  process.env.OTEL_TRACES_EXPORTER ??= 'none'
  process.env.OTEL_LOGS_EXPORTER ??= 'none'
  const sdk = new NodeSDK({
    resource: resourceFromAttributes(atributos),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(),
        exportIntervalMillis: INTERVALO_DE_EXPORTACAO,
      }),
    ],
    instrumentations: [
      new HttpInstrumentation(),
      new ExpressInstrumentation(),
      new NestInstrumentation(),
      new PgInstrumentation(),
      new RuntimeNodeInstrumentation(),
    ],
  })
  sdk.start()
  // Depois do start: antes dele, o Meter global ainda é o de no-op
  zerarContadores()
  // Manda o último lote antes de o docker stop encerrar o processo
  process.once('SIGTERM', () => void sdk.shutdown())
  return sdk
}
