import { register } from 'node:module'

// Carregado antes do Nest (node --import ou o iniciar.mjs), porque a instrumentação automática só
// funciona se entrar antes das bibliotecas. Num app ESM, o gancho do import-in-the-middle é o que
// deixa o OpenTelemetry trocar os módulos importados (ADR-024)
if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
  register('@opentelemetry/instrumentation/hook.mjs', import.meta.url)
  const { iniciarTelemetria } = await import('./compartilhado/metricas/telemetria.js')
  iniciarTelemetria(process.env)
}
