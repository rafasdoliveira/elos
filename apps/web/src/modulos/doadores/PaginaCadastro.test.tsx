import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const CNPJ = '11222333000181'
const CNPJ_COM_MASCARA = '11.222.333/0001-81'
const CONSULTA = `GET /cnpj/${CNPJ}`
const CADASTRO = 'POST /doadores'

const ATIVO = {
  corpo: {
    resultado: 'ativo',
    razaoSocial: 'Padaria Exemplo LTDA',
    endereco: 'Rua Exemplo, 100 · Centro · Fortaleza/CE',
  },
}
const INDISPONIVEL = { corpo: { resultado: 'indisponivel' } }
const FEITO = { status: 201, corpo: { razaoSocial: 'Padaria Exemplo LTDA', consulta: 'feita' } }

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

async function abrir() {
  renderizarRotas(rotas, '/cadastro')
  await screen.findByRole('heading', { name: 'Cadastrar organização' })
}

async function consultar(cnpj = CNPJ_COM_MASCARA) {
  preencher('CNPJ', cnpj)
  fireEvent.click(screen.getByRole('button', { name: 'Consultar' }))
}

function preencherOResto({ aceitar = true } = {}) {
  preencher('Responsável', 'Maria Exemplo')
  preencher('E-mail de acesso', 'contato@padaria.com')
  preencher('Senha', 'senha-bem-longa')
  if (aceitar) {
    fireEvent.click(
      screen.getByLabelText('Li e aceito os termos de uso e a política de privacidade (LGPD)'),
    )
  }
}

function botaoDeEnviar() {
  return screen.getByRole('button', { name: 'Enviar cadastro' })
}

function corpoDoCadastro(adaptador: ReturnType<typeof rotear>): unknown {
  const chamada = adaptador.mock.calls.find(([config]) => config.url === '/doadores')
  return JSON.parse(String(chamada?.[0].data))
}

describe('PaginaCadastro', () => {
  it('chega pelo link "Cadastre sua organização" da tela de entrada', async () => {
    // Arrange
    const semSessao = erro(401, 'Entre.')
    rotear({ 'GET /auth/sessao': [semSessao], 'POST /auth/renovar': [semSessao] })
    renderizarRotas(rotas, '/entrar')

    // Act
    fireEvent.click(await screen.findByRole('link', { name: 'Cadastre sua organização' }))

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Cadastrar organização' }),
    ).toBeInTheDocument()
  })

  it('CA-1 · preenche razão social e endereço pela consulta, sem edição', async () => {
    // Arrange
    rotear({ [CONSULTA]: [ATIVO] })
    await abrir()

    // Act
    await consultar()

    // Assert
    const aviso = await screen.findByText('CNPJ ativo')
    expect(
      within(aviso.closest('[data-slot="alert"]') as HTMLElement).getByText(
        'Razão social e endereço preenchidos pela consulta pública do CNPJ (BrasilAPI).',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Razão social')).toHaveValue('Padaria Exemplo LTDA')
    expect(screen.getByLabelText('Razão social')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Endereço')).toHaveValue(
      'Rua Exemplo, 100 · Centro · Fortaleza/CE',
    )
    expect(screen.getByLabelText('Endereço')).toHaveAttribute('readonly')
  })

  it('CA-2 · recusa o CNPJ com dígito errado sem chamar a api', async () => {
    // Arrange
    const adaptador = rotear({})
    await abrir()

    // Act
    await consultar('11.222.333/0001-82')

    // Assert
    expect(await screen.findByText('CNPJ inválido. Confira os números.')).toBeInTheDocument()
    expect(adaptador).not.toHaveBeenCalled()
  })

  it('CA-3 · CNPJ inexistente mostra o motivo e não deixa enviar', async () => {
    // Arrange
    rotear({ [CONSULTA]: [{ corpo: { resultado: 'inexistente' } }] })
    await abrir()

    // Act
    await consultar()
    preencherOResto()
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(
      await screen.findByText('Não encontramos este CNPJ na Receita Federal. Confira os números.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('CA-4 · CNPJ não ativo mostra a situação em minúsculas e não deixa enviar', async () => {
    // Arrange
    rotear({ [CONSULTA]: [{ corpo: { resultado: 'inativo', situacao: 'BAIXADA' } }] })
    await abrir()

    // Act
    await consultar()
    preencherOResto()
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(
      await screen.findByText(
        'Este CNPJ está baixada na Receita Federal. Só CNPJ ativo pode se cadastrar.',
      ),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('CA-5 · CNPJ já cadastrado orienta a entrar ou recuperar a senha', async () => {
    // Arrange
    rotear({ [CONSULTA]: [{ corpo: { resultado: 'ja-cadastrado' } }] })
    await abrir()

    // Act
    await consultar()
    fireEvent.click(botaoDeEnviar())

    // Assert
    const recusa = await screen.findByText(
      'Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.',
    )
    const bloco = recusa.closest('[data-slot="alert"]') as HTMLElement
    expect(within(bloco).getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar')
    expect(within(bloco).getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute(
      'href',
      '/recuperar-senha',
    )
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('CA-6 · com a consulta fora do ar, pede razão social e endereço e os envia', async () => {
    // Arrange
    const adaptador = rotear({
      [CONSULTA]: [INDISPONIVEL],
      [CADASTRO]: [
        {
          status: 201,
          corpo: {
            razaoSocial: 'Padaria Digitada',
            consulta: 'pendente',
            proximaTentativa: '2026-12-08T17:30:00.000Z',
          },
        },
      ],
    })
    await abrir()
    await consultar()
    expect(
      await screen.findByText(
        'A consulta do CNPJ não respondeu agora. Preencha a razão social e o endereço: conferimos o CNPJ automaticamente antes da análise.',
      ),
    ).toBeInTheDocument()
    preencherOResto()

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(2)
    expect(chamadasA(adaptador, CADASTRO)).toBe(0)

    preencher('Razão social', 'Padaria Digitada')
    preencher('Endereço', 'Rua Digitada, 1')
    fireEvent.click(botaoDeEnviar())
    await screen.findByRole('heading', { name: 'Cadastro em análise' })
    expect(corpoDoCadastro(adaptador)).toMatchObject({
      razaoSocial: 'Padaria Digitada',
      endereco: 'Rua Digitada, 1',
    })
  })

  it('CA-7 · envia o cadastro e mostra que está em análise, com o aviso do e-mail', async () => {
    // Arrange
    const adaptador = rotear({ [CONSULTA]: [ATIVO], [CADASTRO]: [FEITO] })
    await abrir()
    await consultar()
    await screen.findByText('CNPJ ativo')
    preencherOResto()

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByRole('heading', { name: 'Cadastro em análise' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Recebemos o cadastro da Padaria Exemplo LTDA. A equipe do Elos confere os dados e o CNPJ, e você recebe a resposta por e-mail.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Confirme seu e-mail')).toBeInTheDocument()
    expect(corpoDoCadastro(adaptador)).toEqual({
      cnpj: CNPJ,
      responsavel: 'Maria Exemplo',
      email: 'contato@padaria.com',
      senha: 'senha-bem-longa',
      aceiteDosTermos: true,
    })
  })

  it('CA-9 · sem o aceite, o envio mostra o que falta', async () => {
    // Arrange
    rotear({ [CONSULTA]: [ATIVO] })
    await abrir()
    await consultar()
    await screen.findByText('CNPJ ativo')

    // Act
    preencherOResto({ aceitar: false })
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText('Aceite os termos para enviar o cadastro.')).toBeInTheDocument()
  })

  it('o CNPJ usa o teclado numérico no celular', async () => {
    // Act
    await abrir()

    // Assert
    expect(screen.getByLabelText('CNPJ')).toHaveAttribute('inputMode', 'numeric')
  })

  it('CA-10 · mostra a mensagem embaixo de cada campo com problema e não envia', async () => {
    // Arrange
    const adaptador = rotear({ [CONSULTA]: [ATIVO], [CADASTRO]: [FEITO] })
    await abrir()
    await consultar()
    await screen.findByText('CNPJ ativo')
    fireEvent.click(
      screen.getByLabelText('Li e aceito os termos de uso e a política de privacidade (LGPD)'),
    )
    preencher('E-mail de acesso', 'nao-e-email')
    preencher('Senha', 'curta')

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText('Campo obrigatório.')).toBeInTheDocument()
    expect(screen.getByText('Informe um e-mail válido.')).toBeInTheDocument()
    expect(screen.getByText('A senha precisa ter pelo menos 10 caracteres.')).toBeInTheDocument()
    expect(chamadasA(adaptador, CADASTRO)).toBe(0)
  })

  it('CA-11 · e-mail já usado mostra a mensagem da api', async () => {
    // Arrange
    const mensagem =
      'Não foi possível usar este e-mail. Se ele já tem conta, entre ou recupere a senha.'
    rotear({ [CONSULTA]: [ATIVO], [CADASTRO]: [erro(409, mensagem)] })
    await abrir()
    await consultar()
    await screen.findByText('CNPJ ativo')
    preencherOResto()

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('CA-14 · cadastro com a consulta pendente mostra a hora da nova tentativa em Fortaleza', async () => {
    // Arrange
    rotear({
      [CONSULTA]: [INDISPONIVEL],
      [CADASTRO]: [
        {
          status: 201,
          corpo: {
            razaoSocial: 'Padaria Digitada',
            consulta: 'pendente',
            proximaTentativa: '2026-12-08T17:30:00.000Z',
          },
        },
      ],
    })
    await abrir()
    await consultar()
    await screen.findByLabelText('Razão social')
    preencher('Razão social', 'Padaria Digitada')
    preencher('Endereço', 'Rua Digitada, 1')
    preencherOResto()

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText('Consulta do CNPJ pendente')).toBeInTheDocument()
    expect(
      screen.getByText(
        'A consulta não respondeu agora. Tentamos de novo automaticamente às 14:30, e a análise da equipe começa depois dela. Você não precisa fazer nada.',
      ),
    ).toBeInTheDocument()
  })

  it('CA-18 · muitos cadastros do mesmo IP mostram "Muitas tentativas"', async () => {
    // Arrange
    const mensagem = 'Muitas tentativas. Tente de novo em alguns minutos.'
    rotear({ [CONSULTA]: [ATIVO], [CADASTRO]: [erro(429, mensagem)] })
    await abrir()
    await consultar()
    await screen.findByText('CNPJ ativo')
    preencherOResto()

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('CA-19 · muitas consultas do mesmo IP mostram "Muitas tentativas"', async () => {
    // Arrange
    const mensagem = 'Muitas tentativas. Tente de novo em alguns minutos.'
    rotear({ [CONSULTA]: [erro(429, mensagem)] })
    await abrir()

    // Act
    await consultar()

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('CA-20 · não tem os campos da instituição, e o endereço tem a legenda da spec', async () => {
    // Arrange
    rotear({ [CONSULTA]: [ATIVO] })
    await abrir()

    // Act
    await consultar()
    await screen.findByText('CNPJ ativo')

    // Assert
    expect(screen.queryByLabelText('Frente principal')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Responsável técnico/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Registro no conselho')).not.toBeInTheDocument()
    expect(
      screen.getByText(
        'Usado para calcular a distância. Só a instituição que combinar uma retirada vê este endereço, até a retirada terminar.',
      ),
    ).toBeInTheDocument()
  })

  it('consultar outro CNPJ depois de um ativo volta a exigir a consulta', async () => {
    // Arrange
    rotear({ [CONSULTA]: [ATIVO] })
    await abrir()
    await consultar()
    await screen.findByText('CNPJ ativo')
    preencherOResto()

    // Act
    preencher('CNPJ', '11.444.777/0001-61')
    fireEvent.click(botaoDeEnviar())

    // Assert
    await waitFor(() => expect(screen.queryByText('CNPJ ativo')).not.toBeInTheDocument())
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('limita o tamanho do CNPJ, do responsável, do e-mail e da senha (#275)', async () => {
    // Act
    await abrir()

    // Assert
    expect(screen.getByLabelText('CNPJ')).toHaveAttribute('maxLength', '18')
    expect(screen.getByLabelText('Responsável')).toHaveAttribute('maxLength', '120')
    expect(screen.getByLabelText('E-mail de acesso')).toHaveAttribute('maxLength', '254')
    expect(screen.getByLabelText('Senha')).toHaveAttribute('maxLength', '256')
  })

  it('com a consulta fora do ar, limita a razão social e o endereço (#275)', async () => {
    // Arrange
    rotear({ [CONSULTA]: [INDISPONIVEL] })
    await abrir()

    // Act
    await consultar()

    // Assert
    expect(await screen.findByLabelText('Razão social')).toHaveAttribute('maxLength', '200')
    expect(screen.getByLabelText('Endereço')).toHaveAttribute('maxLength', '300')
  })
})
