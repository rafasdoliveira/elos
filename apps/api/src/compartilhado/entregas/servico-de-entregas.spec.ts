import type { PedidoDaEntrega } from '@elos/contratos'
import type { ConfigService } from '@nestjs/config'

import { CotacaoVencida, EntregasIndisponivel, ServicoDeEntregas } from './servico-de-entregas.js'

const TOKEN = 't'.repeat(32)
const COTACAO = {
  veiculo: 'moto' as const,
  coleta: { cep: '60110000' },
  entrega: { cep: '60120000' },
}
const RESPOSTA = {
  id: '5b0f8a52-2f7c-4a43-9c4c-5f0c1b7a9e11',
  veiculo: 'moto',
  distanciaEmKm: 4.2,
  valorEmCentavos: 1308,
  prazoEmMinutos: 40,
  validaAte: '2026-12-10T12:00:00.000Z',
}

const PEDIDO = { referencia: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f' } as unknown as PedidoDaEntrega
const ENTREGA = {
  referencia: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
  codigo: 'ENT-7K2M',
  veiculo: 'moto',
  valorEmCentavos: 1308,
  situacao: 'recebido',
}

function servico(
  variaveis: Record<string, string> = { ENTREGAS_URL: 'http://entregas', ENTREGAS_TOKEN: TOKEN },
) {
  return new ServicoDeEntregas({
    get: (chave: string) => variaveis[chave],
  } as unknown as ConfigService)
}

function fetchFalso(resposta: () => Promise<Response>) {
  const falso = vi.fn(resposta)
  vi.stubGlobal('fetch', falso)
  return falso
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ServicoDeEntregas', () => {
  it('cota pelo serviço, com o token de serviço, e devolve a resposta conferida', async () => {
    // Arrange
    const falso = fetchFalso(() => Promise.resolve(Response.json(RESPOSTA)))

    // Act
    const cotacao = await servico().cotar(COTACAO)

    // Assert
    expect(cotacao).toEqual(RESPOSTA)
    const [url, opcoes] = falso.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.href).toBe('http://entregas/cotacoes')
    expect(opcoes.headers).toMatchObject({ authorization: `Bearer ${TOKEN}` })
  })

  it.each([
    ['sem ENTREGAS_URL', { ENTREGAS_TOKEN: TOKEN }],
    ['com o token curto', { ENTREGAS_URL: 'http://entregas', ENTREGAS_TOKEN: 'curto' }],
  ])('fica indisponível %s, sem chamar a rede', async (_, variaveis) => {
    // Arrange
    const falso = fetchFalso(() => Promise.resolve(Response.json(RESPOSTA)))

    // Act
    const pedido = servico(variaveis).cotar(COTACAO)

    // Assert
    await expect(pedido).rejects.toBeInstanceOf(EntregasIndisponivel)
    expect(falso).not.toHaveBeenCalled()
  })

  it('a cotação vencida no provedor (409) vira CotacaoVencida', async () => {
    // Arrange
    fetchFalso(() => Promise.resolve(new Response(null, { status: 409 })))

    // Act
    const pedido = servico().cotar(COTACAO)

    // Assert
    await expect(pedido).rejects.toBeInstanceOf(CotacaoVencida)
  })

  it.each([
    ['a rede falha', () => Promise.reject(new TypeError('fetch failed'))],
    ['o serviço responde 503', () => Promise.resolve(new Response(null, { status: 503 }))],
    ['a resposta não é JSON', () => Promise.resolve(new Response('<html>', { status: 200 }))],
    ['a resposta foge do contrato', () => Promise.resolve(Response.json({ id: 'x' }))],
  ])('fica indisponível quando %s', async (_, resposta) => {
    // Arrange
    fetchFalso(resposta)

    // Act
    const pedido = servico().cotar(COTACAO)

    // Assert
    await expect(pedido).rejects.toBeInstanceOf(EntregasIndisponivel)
  })

  it('pede a entrega em /entregas e devolve a resposta conferida', async () => {
    // Arrange
    const falso = fetchFalso(() => Promise.resolve(Response.json(ENTREGA)))

    // Act
    const entrega = await servico().pedir(PEDIDO)

    // Assert
    expect(entrega).toEqual(ENTREGA)
    expect((falso.mock.calls[0] as unknown as [URL])[0].href).toBe('http://entregas/entregas')
  })

  it.each([
    [`Bearer ${TOKEN}`, true],
    ['Bearer outro', false],
    [undefined, false],
  ])('confere o token do aviso %j', (authorization, esperado) => {
    // Act
    const confere = servico().tokenConfere(authorization)

    // Assert
    expect(confere).toBe(esperado)
  })

  it('sem token configurado, nenhum aviso confere', () => {
    // Act
    const confere = servico({}).tokenConfere(`Bearer ${TOKEN}`)

    // Assert
    expect(confere).toBe(false)
  })
})
