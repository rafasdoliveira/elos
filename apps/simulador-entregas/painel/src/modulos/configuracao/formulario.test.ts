import { esquemaDoFormulario, paraOFormulario } from './formulario'
import { configuracao } from '@/testes/dados'

function validar(mudanca: Record<string, string>, tarifa?: Record<string, string>) {
  const valores = paraOFormulario(configuracao())
  return esquemaDoFormulario.safeParse({
    ...valores,
    ...mudanca,
    tarifas: { ...valores.tarifas, moto: { ...valores.tarifas.moto, ...tarifa } },
  })
}

function mensagens(resultado: ReturnType<typeof validar>): string[] {
  return resultado.success ? [] : resultado.error.issues.map((problema) => problema.message)
}

describe('formulário da configuração (SPEC-027)', () => {
  it('CA-9 · mostra as tarifas em reais e o resto como está', () => {
    // Act
    const valores = paraOFormulario(configuracao())

    // Assert
    expect(valores.tarifas.moto).toEqual({ base: '6,00', porKm: '1,22', prazo: '40' })
    expect(valores.minutosAteEntrega).toBe('30')
    expect(valores.falhaCancelamento).toBe('5')
  })

  it('CA-10 · converte os reais em centavos, com vírgula ou ponto', () => {
    // Act
    const resultado = validar({}, { base: '7,5', porKm: '0.99' })

    // Assert
    expect(resultado.success && resultado.data.tarifas.moto).toEqual({
      baseEmCentavos: 750,
      porKmEmCentavos: 99,
      prazoEmMinutos: 40,
    })
  })

  it.each([
    [
      'um tempo acima do limite',
      { minutosAteColeta: '1441' },
      undefined,
      'Use um valor de 0 a 1.440.',
    ],
    [
      'uma falha acima de 100%',
      { falhaSemEntregador: '101' },
      undefined,
      'Use um valor de 0 a 100.',
    ],
    ['um tempo quebrado', { minutosAteDesignar: '1,5' }, undefined, 'Use um valor de 0 a 1.440.'],
    ['um tempo vazio', { minutosAteEntrega: '' }, undefined, 'Use um valor de 0 a 1.440.'],
    ['a tarifa base zerada', {}, { base: '0' }, 'Use um valor de 0,01 a 1.000,00.'],
    ['o valor por km acima do limite', {}, { porKm: '100,01' }, 'Use um valor de 0,00 a 100,00.'],
    ['o prazo zerado', {}, { prazo: '0' }, 'Use um valor de 1 a 1.440.'],
    ['um valor com três casas', {}, { base: '1,234' }, 'Use um valor de 0,01 a 1.000,00.'],
  ])('CA-11 · recusa %s com "%s"', (_caso, mudanca, tarifa, mensagem) => {
    // Act
    const resultado = validar(mudanca, tarifa)

    // Assert
    expect(mensagens(resultado)).toEqual([mensagem])
  })
})
