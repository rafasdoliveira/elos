import { fireEvent, screen } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

// Tela 1.2 com "Sou instituição (ONG)" (SPEC-004); o cadastro do doador está em PaginaCadastro.test.tsx
const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const CNPJ = '11222333000181'
const CONSULTA_DE_INSTITUICAO = `GET /cnpj/${CNPJ}?para=instituicao`
const CONSULTA_DE_DOADOR = `GET /cnpj/${CNPJ}`
const CADASTRO = 'POST /instituicoes'

const ATIVA = {
  corpo: {
    resultado: 'ativo',
    razaoSocial: 'Associação Exemplo',
    endereco: 'Rua Exemplo, 200 · Centro · Fortaleza/CE',
  },
}
const FEITO = { status: 201, corpo: { razaoSocial: 'Associação Exemplo', consulta: 'feita' } }

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

function escolher(nome: string) {
  fireEvent.click(screen.getByRole('button', { name: nome }))
}

async function abrir() {
  renderizarRotas(rotas, '/cadastro')
  await screen.findByRole('heading', { name: 'Cadastrar organização' })
}

async function abrirComoInstituicao() {
  await abrir()
  escolher('Sou instituição (ONG)')
}

async function consultar() {
  preencher('CNPJ', '11.222.333/0001-81')
  fireEvent.click(screen.getByRole('button', { name: 'Consultar' }))
}

async function consultarAtiva() {
  await consultar()
  await screen.findByText('CNPJ ativo')
}

function aceitar() {
  fireEvent.click(
    screen.getByLabelText('Li e aceito os termos de uso e a política de privacidade (LGPD)'),
  )
}

function preencherOResto({ aceite = true } = {}) {
  preencher('Responsável', 'Maria Exemplo')
  preencher('E-mail de acesso', 'contato@ong.org.br')
  preencher('Senha', 'senha-bem-longa')
  if (aceite) aceitar()
}

function botaoDeEnviar() {
  return screen.getByRole('button', { name: 'Enviar cadastro' })
}

function corpoDoCadastro(adaptador: ReturnType<typeof rotear>): unknown {
  const chamada = adaptador.mock.calls.find(([config]) => config.url === '/instituicoes')
  return JSON.parse(String(chamada?.[0].data))
}

describe('PaginaCadastro como instituição', () => {
  it('CA-1 · abre com os dois tipos de cadastro e o de estabelecimento escolhido', async () => {
    // Act
    await abrir()

    // Assert
    expect(screen.getByRole('button', { name: 'Sou estabelecimento (doador)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Sou instituição (ONG)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('CA-2 · trocar o tipo apaga o resultado da consulta e desabilita o envio', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_DOADOR]: [ATIVA] })
    await abrir()
    await consultarAtiva()
    preencherOResto()

    // Act
    escolher('Sou instituição (ONG)')
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(screen.queryByText('CNPJ ativo')).not.toBeInTheDocument()
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('CA-3 · CNPJ de natureza fora da tabela mostra a recusa e não deixa enviar', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_INSTITUICAO]: [{ corpo: { resultado: 'natureza-recusada' } }] })
    await abrirComoInstituicao()
    preencherOResto()

    // Act
    await consultar()
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(
      await screen.findByText(
        'Este CNPJ não é de associação, fundação ou organização religiosa. Só essas entidades sem fins lucrativos podem se cadastrar como instituição.',
      ),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('CA-4 · CNPJ ativo da tabela preenche razão social e endereço pela consulta de instituição', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA] })
    await abrirComoInstituicao()

    // Act
    await consultarAtiva()

    // Assert
    expect(screen.getByLabelText('Razão social')).toHaveValue('Associação Exemplo')
    expect(screen.getByLabelText('Razão social')).toHaveAttribute('readonly')
  })

  it('CA-8 · CNPJ já cadastrado orienta a entrar ou recuperar a senha', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_INSTITUICAO]: [{ corpo: { resultado: 'ja-cadastrado' } }] })
    await abrirComoInstituicao()

    // Act
    await consultar()

    // Assert
    expect(
      await screen.findByText(
        'Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toBeInTheDocument()
  })

  it('CA-5 · recusa o CNPJ com dígito errado sem chamar a api', async () => {
    // Arrange
    const adaptador = rotear({})
    await abrirComoInstituicao()

    // Act
    preencher('CNPJ', '11.222.333/0001-82')
    fireEvent.click(screen.getByRole('button', { name: 'Consultar' }))

    // Assert
    expect(await screen.findByText('CNPJ inválido. Confira os números.')).toBeInTheDocument()
    expect(adaptador).not.toHaveBeenCalled()
  })

  it('CA-6 · CNPJ inexistente mostra o motivo e não deixa enviar', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_INSTITUICAO]: [{ corpo: { resultado: 'inexistente' } }] })
    await abrirComoInstituicao()
    preencherOResto()

    // Act
    await consultar()
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(
      await screen.findByText('Não encontramos este CNPJ na Receita Federal. Confira os números.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Consulte o CNPJ antes de enviar o cadastro.'),
    ).toBeInTheDocument()
  })

  it('CA-7 · CNPJ não ativo mostra a situação em minúsculas e não deixa enviar', async () => {
    // Arrange
    rotear({
      [CONSULTA_DE_INSTITUICAO]: [{ corpo: { resultado: 'inativo', situacao: 'BAIXADA' } }],
    })
    await abrirComoInstituicao()
    preencherOResto()

    // Act
    await consultar()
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

  it('CA-10 · com a consulta fora do ar, razão social e endereço ficam editáveis e obrigatórios', async () => {
    // Arrange
    const adaptador = rotear({
      [CONSULTA_DE_INSTITUICAO]: [{ corpo: { resultado: 'indisponivel' } }],
      [CADASTRO]: [FEITO],
    })
    await abrirComoInstituicao()
    await consultar()
    await screen.findByText(
      'A consulta do CNPJ não respondeu agora. Preencha a razão social e o endereço: conferimos o CNPJ automaticamente antes da análise.',
    )
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Alimentação' }))

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(2)
    expect(screen.getByLabelText('Razão social')).not.toHaveAttribute('readonly')
    expect(chamadasA(adaptador, CADASTRO)).toBe(0)
  })

  it('CA-17 · sem o aceite, o envio mostra o que falta', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA] })
    await abrirComoInstituicao()
    await consultarAtiva()

    // Act
    preencherOResto({ aceite: false })
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText('Aceite os termos para enviar o cadastro.')).toBeInTheDocument()
  })

  it('CA-11 · mostra a frente principal sem nenhuma opção escolhida', async () => {
    // Act
    await abrirComoInstituicao()

    // Assert
    const frentes = screen.getAllByRole('radio')
    expect(frentes.map((frente) => frente.closest('label')?.textContent)).toEqual([
      'Alimentação',
      'Saúde',
      'Assistência social',
    ])
    expect(frentes.every((frente) => frente.getAttribute('aria-checked') === 'false')).toBe(true)
  })

  it('CA-11 · sem a frente, mostra "Campo obrigatório." e não envia', async () => {
    // Arrange
    const adaptador = rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA], [CADASTRO]: [FEITO] })
    await abrirComoInstituicao()
    await consultarAtiva()
    preencherOResto()

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText('Campo obrigatório.')).toBeInTheDocument()
    expect(chamadasA(adaptador, CADASTRO)).toBe(0)
  })

  it('CA-12 · na saúde, mostra os campos do responsável técnico com as legendas', async () => {
    // Arrange
    await abrirComoInstituicao()

    // Act
    fireEvent.click(screen.getByRole('radio', { name: 'Saúde' }))

    // Assert
    expect(
      screen.getByLabelText('Responsável técnico (frente de saúde)'),
    ).toHaveAccessibleDescription('Obrigatório na frente de saúde, para receber medicamentos.')
    expect(screen.getByLabelText('Registro no conselho')).toHaveAccessibleDescription(
      'Conferido pela equipe na aprovação.',
    )
  })

  it('CA-12 · na saúde, sem o responsável técnico, mostra "Campo obrigatório." e não envia', async () => {
    // Arrange
    const adaptador = rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA], [CADASTRO]: [FEITO] })
    await abrirComoInstituicao()
    await consultarAtiva()
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Saúde' }))

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(2)
    expect(chamadasA(adaptador, CADASTRO)).toBe(0)
  })

  it('CA-13 · fora da saúde, os campos do responsável técnico não aparecem', async () => {
    // Arrange
    await abrirComoInstituicao()

    // Act
    fireEvent.click(screen.getByRole('radio', { name: 'Assistência social' }))

    // Assert
    expect(screen.queryByLabelText('Responsável técnico (frente de saúde)')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Registro no conselho')).not.toBeInTheDocument()
  })

  it('CA-14 · o endereço tem a legenda da instituição', async () => {
    // Arrange
    rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA] })
    await abrirComoInstituicao()

    // Act
    await consultarAtiva()

    // Assert
    expect(screen.getByLabelText('Endereço')).toHaveAccessibleDescription(
      'Usado só para calcular a distância e para a entrega; nunca aparece para doadores.',
    )
  })

  it('CA-15 · envia o cadastro da saúde e mostra que está em análise', async () => {
    // Arrange
    const adaptador = rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA], [CADASTRO]: [FEITO] })
    await abrirComoInstituicao()
    await consultarAtiva()
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Saúde' }))
    preencher('Responsável técnico (frente de saúde)', 'Joana Exemplo')
    preencher('Registro no conselho', 'CRF-CE 12345')

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(
      await screen.findByText(
        'Recebemos o cadastro da Associação Exemplo. A equipe do Elos confere os dados e o CNPJ, e você recebe a resposta por e-mail.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Confirme seu e-mail')).toBeInTheDocument()
    expect(corpoDoCadastro(adaptador)).toEqual({
      cnpj: CNPJ,
      frente: 'saude',
      responsavelTecnico: 'Joana Exemplo',
      registroNoConselho: 'CRF-CE 12345',
      responsavel: 'Maria Exemplo',
      email: 'contato@ong.org.br',
      senha: 'senha-bem-longa',
      aceiteDosTermos: true,
    })
  })

  it('CA-15 · fora da saúde, não envia os campos do responsável técnico', async () => {
    // Arrange
    const adaptador = rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA], [CADASTRO]: [FEITO] })
    await abrirComoInstituicao()
    await consultarAtiva()
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Saúde' }))
    preencher('Responsável técnico (frente de saúde)', 'Joana Exemplo')
    fireEvent.click(screen.getByRole('radio', { name: 'Alimentação' }))

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    await screen.findByRole('heading', { name: 'Cadastro em análise' })
    expect(corpoDoCadastro(adaptador)).not.toHaveProperty('responsavelTecnico')
  })

  it('CA-19 · e-mail já usado mostra a mensagem da api', async () => {
    // Arrange
    const mensagem =
      'Não foi possível usar este e-mail. Se ele já tem conta, entre ou recupere a senha.'
    rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA], [CADASTRO]: [erro(409, mensagem)] })
    await abrirComoInstituicao()
    await consultarAtiva()
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Alimentação' }))

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('CA-22 · cadastro com a consulta pendente mostra o aviso da nova tentativa', async () => {
    // Arrange
    rotear({
      [CONSULTA_DE_INSTITUICAO]: [{ corpo: { resultado: 'indisponivel' } }],
      [CADASTRO]: [
        {
          status: 201,
          corpo: {
            razaoSocial: 'Associação Digitada',
            consulta: 'pendente',
            proximaTentativa: '2026-12-08T18:30:00.000Z',
          },
        },
      ],
    })
    await abrirComoInstituicao()
    await consultar()
    await screen.findByText(/A consulta do CNPJ não respondeu agora/)
    preencher('Razão social', 'Associação Digitada')
    preencher('Endereço', 'Rua Digitada, 1')
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Alimentação' }))

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText('Consulta do CNPJ pendente')).toBeInTheDocument()
    expect(screen.getByText(/às 15:30/)).toBeInTheDocument()
  })

  it('CA-26 · muitos cadastros do mesmo IP mostram "Muitas tentativas"', async () => {
    // Arrange
    const mensagem = 'Muitas tentativas. Tente de novo em alguns minutos.'
    rotear({ [CONSULTA_DE_INSTITUICAO]: [ATIVA], [CADASTRO]: [erro(429, mensagem)] })
    await abrirComoInstituicao()
    await consultarAtiva()
    preencherOResto()
    fireEvent.click(screen.getByRole('radio', { name: 'Alimentação' }))

    // Act
    fireEvent.click(botaoDeEnviar())

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('na saúde, limita o responsável técnico e o registro no conselho (#275)', async () => {
    // Arrange
    await abrirComoInstituicao()

    // Act
    fireEvent.click(screen.getByRole('radio', { name: 'Saúde' }))

    // Assert
    expect(screen.getByLabelText('Responsável técnico (frente de saúde)')).toHaveAttribute(
      'maxLength',
      '120',
    )
    expect(screen.getByLabelText('Registro no conselho')).toHaveAttribute('maxLength', '40')
  })
})
