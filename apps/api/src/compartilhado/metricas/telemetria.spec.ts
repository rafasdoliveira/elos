import { atributosDoServico, iniciarTelemetria } from './telemetria.js'

describe('telemetria (ADR-024)', () => {
  it('sem OTEL_EXPORTER_OTLP_ENDPOINT, o SDK não sobe', () => {
    // Act
    const sdk = iniciarTelemetria({ VERSAO: '0.3.0', AMBIENTE: 'producao' })

    // Assert
    expect(sdk).toBeNull()
  })

  it('identifica o serviço pelo nome, a versão e o ambiente', () => {
    // Act
    const atributos = atributosDoServico({
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://elos-alloy:4318',
      VERSAO: '0.3.0',
      AMBIENTE: 'homologacao',
    })

    // Assert
    expect(atributos).toEqual({
      'service.name': 'api',
      'service.version': '0.3.0',
      'deployment.environment.name': 'homologacao',
    })
  })
})
