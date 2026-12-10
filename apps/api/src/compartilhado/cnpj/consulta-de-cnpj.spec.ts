import type { ConfigService } from '@nestjs/config'

import { ConsultaDeCnpj } from './consulta-de-cnpj.js'

const RESPOSTA_DA_BRASILAPI = {
  cnpj: '11222333000181',
  razao_social: 'PADARIA EXEMPLO LTDA',
  descricao_situacao_cadastral: 'ATIVA',
  codigo_natureza_juridica: 2062,
  logradouro: 'RUA EXEMPLO',
  numero: '100',
  complemento: 'LOJA 1',
  bairro: 'CENTRO',
  municipio: 'FORTALEZA',
  uf: 'CE',
  cep: '60000000',
  ddd_telefone_1: '8530000000',
  email: 'socio@exemplo.com.br',
  qsa: [{ nome_socio: 'FULANO DE TAL' }],
}

function configFalsa(): ConfigService {
  return { get: vi.fn().mockReturnValue(undefined) } as unknown as ConfigService
}

function respostaHttp(status: number, corpo: unknown = {}): Response {
  return new Response(JSON.stringify(corpo), { status })
}

describe('ConsultaDeCnpj', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('CA-1 · devolve razão social, situação e endereço do CNPJ encontrado', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaHttp(200, RESPOSTA_DA_BRASILAPI)))
    const consulta = new ConsultaDeCnpj(configFalsa())

    // Act
    const resultado = await consulta.consultar('11222333000181')

    // Assert
    expect(resultado).toEqual({
      tipo: 'encontrado',
      razaoSocial: 'PADARIA EXEMPLO LTDA',
      situacao: 'ATIVA',
      codigoNaturezaJuridica: '2062',
      endereco: 'RUA EXEMPLO, 100, LOJA 1 · CENTRO · FORTALEZA/CE',
      cep: '60000000',
    })
  })

  it('CA-13 · não devolve sócios, telefone nem e-mail da BrasilAPI', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaHttp(200, RESPOSTA_DA_BRASILAPI)))
    const consulta = new ConsultaDeCnpj(configFalsa())

    // Act
    const resultado = await consulta.consultar('11222333000181')

    // Assert
    expect(JSON.stringify(resultado)).not.toMatch(/FULANO|socio@|8530000000/)
  })

  it('CA-3 · devolve inexistente quando a BrasilAPI responde 404', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaHttp(404)))
    const consulta = new ConsultaDeCnpj(configFalsa())

    // Act
    const resultado = await consulta.consultar('11222333000181')

    // Assert
    expect(resultado).toEqual({ tipo: 'inexistente' })
  })

  it.each([500, 503, 429])(
    'CA-6 · devolve indisponível quando a BrasilAPI responde %i',
    async (status) => {
      // Arrange
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaHttp(status)))
      const consulta = new ConsultaDeCnpj(configFalsa())

      // Act
      const resultado = await consulta.consultar('11222333000181')

      // Assert
      expect(resultado).toEqual({ tipo: 'indisponivel' })
    },
  )

  it('CA-6 · devolve indisponível quando a BrasilAPI não responde no prazo', async () => {
    // Arrange
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('tempo', 'TimeoutError')))
    const consulta = new ConsultaDeCnpj(configFalsa())

    // Act
    const resultado = await consulta.consultar('11222333000181')

    // Assert
    expect(resultado).toEqual({ tipo: 'indisponivel' })
  })

  it('CA-6 · chama a BrasilAPI com limite de 5 segundos', async () => {
    // Arrange
    const fetchFalso = vi.fn().mockResolvedValue(respostaHttp(404))
    vi.stubGlobal('fetch', fetchFalso)
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const consulta = new ConsultaDeCnpj(configFalsa())

    // Act
    await consulta.consultar('11222333000181')

    // Assert
    expect(timeout).toHaveBeenCalledWith(5000)
    expect(fetchFalso).toHaveBeenCalledWith(
      'https://brasilapi.com.br/api/cnpj/v1/11222333000181',
      expect.anything(),
    )
  })

  it('identifica o Elos no User-Agent, porque a BrasilAPI recusa com 429 o padrão do Node', async () => {
    // Arrange
    const fetchFalso = vi.fn().mockResolvedValue(respostaHttp(200, RESPOSTA_DA_BRASILAPI))
    vi.stubGlobal('fetch', fetchFalso)
    const consulta = new ConsultaDeCnpj(configFalsa())

    // Act
    await consulta.consultar('11222333000181')

    // Assert
    expect(fetchFalso).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ headers: { 'user-agent': 'Elos (+https://elos.amorlin.dev)' } }),
    )
  })
})
