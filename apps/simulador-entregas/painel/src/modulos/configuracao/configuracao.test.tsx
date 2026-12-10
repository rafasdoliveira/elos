import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { configuracao, erro, SESSAO } from '@/testes/dados'
import { renderizarRotas } from '@/testes/renderizar'

type Resposta = { status?: number; corpo?: unknown }

function abrir(extras: Record<string, Resposta[]> = {}) {
  const api = rotear({
    'GET /sessao': [SESSAO],
    'GET /configuracao': [{ corpo: configuracao() }],
    ...extras,
  })
  renderizarRotas(rotas, '/configuracao')
  return api
}

function campo(nome: string) {
  return screen.getByLabelText(nome)
}

function digitar(nome: string, valor: string) {
  fireEvent.change(campo(nome), { target: { value: valor } })
}

function salvar() {
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
}

describe('configuração da simulação (SPEC-027, tela 6.4)', () => {
  it('CA-9 · mostra as tarifas em reais, os tempos, as falhas e o modo manual', async () => {
    // Act
    abrir()

    // Assert
    expect(await screen.findByLabelText('Tarifa base da moto (R$)')).toHaveValue('6,00')
    expect(campo('Por km do carro (R$)')).toHaveValue('3,07')
    expect(campo('Prazo médio do carro (min)')).toHaveValue('70')
    expect(campo('Até designar o entregador (min)')).toHaveValue('2')
    expect(campo('Da coleta até a entrega (min)')).toHaveValue('30')
    expect(campo('Sem entregador (%)')).toHaveValue('10')
    expect(campo('Cancelamento pelo entregador (%)')).toHaveValue('5')
    expect(screen.getByRole('switch', { name: 'Modo manual' })).not.toBeChecked()
  })

  it('CA-10 · "Salvar" envia os valores, mostra "Configuração salva." e mantém os valores novos', async () => {
    // Arrange
    const api = abrir({ 'PUT /configuracao': [{ status: 204 }] })
    await screen.findByLabelText('Tarifa base da moto (R$)')
    digitar('Tarifa base da moto (R$)', '7,50')
    digitar('Até a coleta (min)', '1')
    fireEvent.click(screen.getByRole('switch', { name: 'Modo manual' }))

    // Act
    salvar()

    // Assert
    expect(await screen.findByText('Configuração salva.')).toBeInTheDocument()
    expect(campo('Tarifa base da moto (R$)')).toHaveValue('7,50')
    const [envio] = api.mock.calls.find(([config]) => config.method === 'put') ?? []
    const corpo = JSON.parse(String(envio?.data)) as unknown
    expect(corpo).toEqual({
      modoManual: true,
      minutosAteDesignar: 2,
      minutosAteColeta: 1,
      minutosAteEntrega: 30,
      falhaSemEntregador: 10,
      falhaCancelamento: 5,
      tarifas: {
        moto: { baseEmCentavos: 750, porKmEmCentavos: 122, prazoEmMinutos: 40 },
        carro: { baseEmCentavos: 1200, porKmEmCentavos: 307, prazoEmMinutos: 70 },
      },
    })
  })

  it('CA-11 · um valor fora do limite mostra a mensagem no campo e não chama o servidor', async () => {
    // Arrange
    const api = abrir()
    await screen.findByLabelText('Sem entregador (%)')
    digitar('Sem entregador (%)', '101')

    // Act
    salvar()

    // Assert
    expect(await screen.findByText('Use um valor de 0 a 100.')).toBeInTheDocument()
    expect(chamadasA(api, 'PUT /configuracao')).toBe(0)
  })

  it('CA-12 · a falha ao salvar mostra a mensagem e mantém o que foi digitado', async () => {
    // Arrange
    abrir({ 'PUT /configuracao': [erro(500, 'Erro inesperado. Tente de novo.')] })
    await screen.findByLabelText('Até a coleta (min)')
    digitar('Até a coleta (min)', '7')

    // Act
    salvar()

    // Assert
    expect(await screen.findByText('Não foi possível salvar. Tente de novo.')).toBeInTheDocument()
    expect(campo('Até a coleta (min)')).toHaveValue('7')
  })

  it('CA-13 · mostra a URL do webhook só como leitura e o segredo como "definido no ambiente"', async () => {
    // Act
    abrir()

    // Assert
    const webhook = within(await screen.findByRole('region', { name: 'Webhook' }))
    expect(webhook.getByLabelText('URL do webhook')).toHaveValue(
      'http://entregas.exemplo.test/provedor/eventos',
    )
    expect(webhook.getByLabelText('URL do webhook')).toHaveAttribute('readonly')
    expect(webhook.getByText('Segredo da assinatura: definido no ambiente')).toBeInTheDocument()
  })

  it('CA-10 · mudar um campo depois de salvar tira "Configuração salva."', async () => {
    // Arrange
    abrir({ 'PUT /configuracao': [{ status: 204 }] })
    await screen.findByLabelText('Até a coleta (min)')
    salvar()
    await screen.findByText('Configuração salva.')

    // Act
    digitar('Até a coleta (min)', '3')

    // Assert
    expect(screen.queryByText('Configuração salva.')).not.toBeInTheDocument()
  })

  it('CA-9 · o cabeçalho leva à configuração', async () => {
    // Arrange
    rotear({
      'GET /sessao': [SESSAO],
      'GET /pedidos': [
        {
          corpo: {
            metricas: { emAndamento: 0, entregues: 0, comFalha: 0, avisosEsgotados: 0 },
            pedidos: [],
            temMais: false,
          },
        },
      ],
      'GET /configuracao': [{ corpo: configuracao() }],
    })
    renderizarRotas(rotas, '/')
    const link = await screen.findByRole('link', { name: 'Configuração' })

    // Act
    fireEvent.click(link)

    // Assert
    expect(await screen.findByRole('heading', { name: 'Configuração' })).toBeInTheDocument()
  })
})
