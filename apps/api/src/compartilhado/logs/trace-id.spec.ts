import { lerOuGerarTraceId } from './trace-id.js'

const FORMATO_DO_TRACE_ID = /^[0-9a-f]{32}$/

describe('lerOuGerarTraceId', () => {
  it('mantém o trace id recebido quando ele tem 32 hexadecimais', () => {
    // Act
    const traceId = lerOuGerarTraceId('4bf92f3577b34da6a3ce929d0e0e4736')

    // Assert
    expect(traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
  })

  it('aceita o trace id em maiúsculas e o devolve em minúsculas', () => {
    // Act
    const traceId = lerOuGerarTraceId('4BF92F3577B34DA6A3CE929D0E0E4736')

    // Assert
    expect(traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
  })

  it('gera um trace id novo quando a requisição não traz nenhum', () => {
    // Act
    const traceId = lerOuGerarTraceId(undefined)

    // Assert
    expect(traceId).toMatch(FORMATO_DO_TRACE_ID)
  })

  it('troca o valor recebido fora do formato, para nada estranho entrar nos logs', () => {
    // Act
    // "xyz" tem letras fora do hexadecimal: um id gerado nunca o contém, e o teste não depende do sorteio
    const traceId = lerOuGerarTraceId('xyz\n{"nivel":"error"}')

    // Assert
    expect(traceId).toMatch(FORMATO_DO_TRACE_ID)
    expect(traceId).not.toContain('xyz')
  })

  it('troca o trace id só de zeros, que o W3C considera inválido', () => {
    // Act
    const traceId = lerOuGerarTraceId('0'.repeat(32))

    // Assert
    expect(traceId).not.toBe('0'.repeat(32))
  })

  it('gera ids diferentes a cada requisição', () => {
    // Act
    const ids = new Set(Array.from({ length: 50 }, () => lerOuGerarTraceId(undefined)))

    // Assert
    expect(ids.size).toBe(50)
  })
})
