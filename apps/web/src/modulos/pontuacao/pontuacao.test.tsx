import { fireEvent, screen, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const ADMIN = { corpo: { perfil: 'admin' } }
const CONFIGURACAO = 'GET /pontuacao'
const SALVAR = 'PUT /pontuacao'
const HISTORICO = 'GET /pontuacao/historico'
const V1 = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'

const INICIAL = {
  pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
  prazoPereciveisHoras: 2,
  prazoDemaisHoras: 24,
  digitosDoCep: 2,
  versao: null,
}

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: '4bf92f3577b34da6a3ce929d0e0e4736' } }
}

async function abrir(extras: Record<string, unknown> = {}) {
  const adaptador = rotear({
    'GET /auth/sessao': [ADMIN],
    [CONFIGURACAO]: [{ corpo: INICIAL }],
    [HISTORICO]: [{ corpo: [] }],
    ...extras,
  })
  renderizarRotas(rotas, '/admin/pontuacao')
  await screen.findByDisplayValue('30')
  return adaptador
}

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

function salvar() {
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
}

describe('Pontuação e prazos (SPEC-021)', () => {
  it('CA-1 · o item "Pontuação" abre a tela com os valores atuais e a soma', async () => {
    // Arrange
    rotear({
      'GET /auth/sessao': [ADMIN],
      'GET /cadastros/pendentes': [{ corpo: [] }],
      'GET /impacto': [{ status: 500, corpo: {} }],
      [CONFIGURACAO]: [{ corpo: INICIAL }],
      [HISTORICO]: [{ corpo: [] }],
    })
    renderizarRotas(rotas, '/admin')

    // Act
    fireEvent.click(await screen.findByRole('link', { name: 'Pontuação' }))

    // Assert
    expect(await screen.findByRole('heading', { name: 'Pontuação e prazos' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Prioridade')).toHaveValue('30')
    expect(screen.getByLabelText('Urgência')).toHaveValue('25')
    expect(screen.getByLabelText('Proximidade')).toHaveValue('20')
    expect(screen.getByLabelText('Equidade')).toHaveValue('25')
    expect(screen.getByText('Soma: 100')).toBeInTheDocument()
    expect(screen.getByLabelText('Prazo para perecíveis (horas)')).toHaveValue('2')
    expect(screen.getByLabelText('Prazo para as demais (horas)')).toHaveValue('24')
    expect(screen.getByLabelText('Dígitos do CEP iguais')).toHaveValue('2')
  })

  it('CA-2 · salva os pesos novos e mostra "Configuração salva."', async () => {
    // Arrange
    const salvos = {
      ...INICIAL,
      pesos: { prioridade: 40, urgencia: 20, proximidade: 20, equidade: 20 },
      versao: V1,
    }
    const adaptador = await abrir({
      [CONFIGURACAO]: [{ corpo: INICIAL }, { corpo: salvos }],
      [SALVAR]: [{ corpo: salvos }],
    })
    preencher('Prioridade', '40')
    preencher('Urgência', '20')
    preencher('Equidade', '20')

    // Act
    salvar()

    // Assert
    expect(await screen.findByText('Configuração salva.')).toBeInTheDocument()
    expect(screen.getByLabelText('Prioridade')).toHaveValue('40')
    expect(screen.getByLabelText('Urgência')).toHaveValue('20')
    const chamada = adaptador.mock.calls.find(([config]) => config.method === 'put')
    expect(JSON.parse(String(chamada?.[0].data))).toEqual({
      ...INICIAL,
      pesos: { prioridade: 40, urgencia: 20, proximidade: 20, equidade: 20 },
    })
  })

  it('CA-3 · os pesos que somam 95 mostram a soma e não enviam nada', async () => {
    // Arrange
    const adaptador = await abrir()
    preencher('Proximidade', '15')

    // Act
    salvar()

    // Assert
    expect(await screen.findByText('Os pesos precisam somar 100 (hoje: 95).')).toBeInTheDocument()
    expect(chamadasA(adaptador, SALVAR)).toBe(0)
  })

  it.each(['', '-1', '10.5', '101'])(
    'CA-4 · o peso "%s" mostra a regra e não envia',
    async (peso) => {
      // Arrange
      const adaptador = await abrir()
      preencher('Prioridade', peso)

      // Act
      salvar()

      // Assert
      expect(await screen.findByText('Informe um número inteiro de 0 a 100.')).toBeInTheDocument()
      expect(chamadasA(adaptador, SALVAR)).toBe(0)
    },
  )

  it.each([
    ['Prazo para perecíveis (horas)', '25', 'Use de 2 a 24 horas.'],
    ['Prazo para as demais (horas)', '12', 'Use de 24 a 72 horas.'],
  ])('CA-5 · "%s" com %s mostra "%s" e não envia', async (rotulo, valor, mensagem) => {
    // Arrange
    const adaptador = await abrir()
    preencher(rotulo, valor)

    // Act
    salvar()

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
    expect(chamadasA(adaptador, SALVAR)).toBe(0)
  })

  it('CA-6 · 6 dígitos do CEP mostram a regra e não enviam', async () => {
    // Arrange
    const adaptador = await abrir()
    preencher('Dígitos do CEP iguais', '6')

    // Act
    salvar()

    // Assert
    expect(await screen.findByText('Use de 2 a 5 dígitos.')).toBeInTheDocument()
    expect(chamadasA(adaptador, SALVAR)).toBe(0)
  })

  it('CA-7 · se outro admin salvou antes, mostra o aviso e os valores dele', async () => {
    // Arrange
    const doOutro = { ...INICIAL, digitosDoCep: 4, versao: V1 }
    await abrir({
      [CONFIGURACAO]: [{ corpo: INICIAL }, { corpo: doOutro }],
      [SALVAR]: [
        erro(409, 'A configuração mudou enquanto você editava. Confira os valores novos.'),
      ],
    })
    preencher('Dígitos do CEP iguais', '3')

    // Act
    salvar()

    // Assert
    expect(
      await screen.findByText(
        'A configuração mudou enquanto você editava. Confira os valores novos.',
      ),
    ).toBeInTheDocument()
    expect(await screen.findByDisplayValue('4')).toBe(
      screen.getByLabelText('Dígitos do CEP iguais'),
    )
  })

  it('CA-11 · o histórico mostra a hora em Fortaleza, o e-mail e os campos mudados', async () => {
    // Act
    await abrir({
      [HISTORICO]: [
        {
          corpo: [
            {
              id: V1,
              em: '2026-12-09T18:05:00.000Z',
              email: 'admin@exemplo.org',
              campos: [
                { campo: 'prioridade', de: 30, para: 40 },
                { campo: 'digitosDoCep', de: 2, para: 3 },
              ],
            },
          ],
        },
      ],
    })

    // Assert
    const historico = await screen.findByRole('region', { name: 'Histórico de mudanças' })
    for (const texto of [
      '09/12/2026 15:05',
      'admin@exemplo.org',
      'Peso da prioridade: 30 → 40',
      'Dígitos do CEP iguais: 2 → 3',
    ]) {
      expect(await within(historico).findByText(texto)).toBeInTheDocument()
    }
  })

  it('CA-12 · sem mudança, o histórico avisa que valem os valores iniciais', async () => {
    // Act
    await abrir()

    // Assert
    expect(
      await screen.findByText('Nenhuma mudança ainda. Valem os valores iniciais.'),
    ).toBeInTheDocument()
  })

  it.each([
    ['Prioridade'],
    ['Urgência'],
    ['Proximidade'],
    ['Equidade'],
    ['Prazo para perecíveis (horas)'],
    ['Prazo para as demais (horas)'],
    ['Dígitos do CEP iguais'],
  ])('#296 · o campo "%s" tem a ajuda ao lado', async (rotulo) => {
    // Arrange
    await abrir()

    // Assert
    expect(screen.getByRole('button', { name: `Sobre ${rotulo}` })).toBeInTheDocument()
    expect(screen.getByLabelText(rotulo)).toBeInTheDocument()
  })

  it('#296 · a ajuda abre com um toque, como no celular', async () => {
    // Arrange
    await abrir()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Sobre Equidade' }))

    // Assert
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /sobe para quem está há mais tempo sem receber/,
    )
  })
})
