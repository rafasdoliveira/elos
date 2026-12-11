import { MENSAGEM_DE_EMAIL_NAO_CONFIRMADO } from '@elos/contratos'
import { fireEvent, screen } from '@testing-library/react'

import { rotas } from '@/rotas'
import { chamadasA, rotear } from '@/testes/api-falsa'
import { renderizarRotas } from '@/testes/renderizar'

const TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const SEM_SESSAO = { status: 401, corpo: { status: 401, mensagem: 'Entre.', traceId: TRACE_ID } }

function erro(status: number, mensagem: string) {
  return { status, corpo: { status, mensagem, traceId: TRACE_ID } }
}

function semSessao(outras: Record<string, Parameters<typeof rotear>[0][string]> = {}) {
  return rotear({
    'GET /auth/sessao': [SEM_SESSAO],
    'POST /auth/renovar': [SEM_SESSAO],
    ...outras,
  })
}

function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

async function abrirEPreencher(email = 'maria@exemplo.com', senha = 'senha-bem-longa') {
  renderizarRotas(rotas, '/entrar')
  await screen.findByRole('button', { name: 'Entrar' })
  preencher('E-mail', email)
  preencher('Senha', senha)
}

describe('PaginaEntrar', () => {
  it.each([
    ['empresa', 'Painel do doador'],
    ['instituicao', 'Painel da instituição'],
    ['admin', 'Aprovações de cadastro'],
  ])('CA-1 · leva a conta %s ao próprio painel', async (perfil, titulo) => {
    // Arrange
    semSessao({ 'POST /auth/entrar': [{ corpo: { perfil } }] })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByRole('heading', { name: titulo })).toBeInTheDocument()
  })

  it('CA-3 · mostra a mensagem da api para e-mail ou senha errados', async () => {
    // Arrange
    semSessao({ 'POST /auth/entrar': [erro(401, 'E-mail ou senha incorretos.')] })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeInTheDocument()
  })

  it('CA-4 · com o e-mail não confirmado, mostra o motivo e o botão "Reenviar link"', async () => {
    // Arrange
    semSessao({ 'POST /auth/entrar': [erro(403, MENSAGEM_DE_EMAIL_NAO_CONFIRMADO)] })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByText(MENSAGEM_DE_EMAIL_NAO_CONFIRMADO)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reenviar link' })).toBeInTheDocument()
  })

  it('CA-18 · "Reenviar link" envia o e-mail digitado e mostra a mensagem do reenvio', async () => {
    // Arrange
    const adaptador = semSessao({
      'POST /auth/entrar': [erro(403, MENSAGEM_DE_EMAIL_NAO_CONFIRMADO)],
      'POST /auth/reenviar-confirmacao': [{ status: 202 }],
    })
    await abrirEPreencher()
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByRole('button', { name: 'Reenviar link' })

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar link' }))

    // Assert
    expect(
      await screen.findByText(
        'Se este e-mail tiver um cadastro esperando confirmação, enviamos um novo link. Ele vale por 24 horas.',
      ),
    ).toBeInTheDocument()
    expect(chamadasA(adaptador, 'POST /auth/reenviar-confirmacao')).toBe(1)
  })

  it('CA-5 · mostra o motivo do cadastro em análise, sem o botão de reenvio', async () => {
    // Arrange
    const mensagem = 'Seu cadastro está em análise. Você recebe a resposta por e-mail.'
    semSessao({ 'POST /auth/entrar': [erro(403, mensagem)] })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reenviar link' })).not.toBeInTheDocument()
  })

  it('CA-6 · mostra o motivo do cadastro recusado', async () => {
    // Arrange
    const mensagem = 'Seu cadastro não foi aprovado. Motivo: CNPJ baixada na Receita Federal'
    semSessao({ 'POST /auth/entrar': [erro(403, mensagem)] })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByText(mensagem)).toBeInTheDocument()
  })

  it('CA-12 (SPEC-009) · o admin desativado vê "Esta conta foi desativada."', async () => {
    // Arrange
    semSessao({ 'POST /auth/entrar': [erro(403, 'Esta conta foi desativada.')] })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByText('Esta conta foi desativada.')).toBeInTheDocument()
  })

  it('CA-24 · o reenvio bloqueado pelo limite mostra "Muitas tentativas..."', async () => {
    // Arrange
    semSessao({
      'POST /auth/entrar': [erro(403, MENSAGEM_DE_EMAIL_NAO_CONFIRMADO)],
      'POST /auth/reenviar-confirmacao': [
        erro(429, 'Muitas tentativas. Tente de novo em alguns minutos.'),
      ],
    })
    await abrirEPreencher()
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByRole('button', { name: 'Reenviar link' })

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar link' }))

    // Assert
    expect(
      await screen.findByText('Muitas tentativas. Tente de novo em alguns minutos.'),
    ).toBeInTheDocument()
  })

  it('CA-7 · com os campos vazios, mostra "Campo obrigatório." e não envia', async () => {
    // Arrange
    const adaptador = semSessao()
    await abrirEPreencher('', '')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(2)
    expect(chamadasA(adaptador, 'POST /auth/entrar')).toBe(0)
  })

  it('CA-7 · com o e-mail em formato inválido, mostra "Informe um e-mail válido."', async () => {
    // Arrange
    semSessao()
    await abrirEPreencher('sem-arroba')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument()
  })

  it('CA-8 · mostra a mensagem do limite de tentativas', async () => {
    // Arrange
    semSessao({
      'POST /auth/entrar': [erro(429, 'Muitas tentativas. Tente de novo em alguns minutos.')],
    })
    await abrirEPreencher()

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(
      await screen.findByText('Muitas tentativas. Tente de novo em alguns minutos.'),
    ).toBeInTheDocument()
  })

  it('CA-9 · com a sessão aberta, /entrar leva ao painel sem mostrar o formulário', async () => {
    // Arrange
    rotear({ 'GET /auth/sessao': [{ corpo: { perfil: 'instituicao' } }] })

    // Act
    renderizarRotas(rotas, '/entrar')

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Painel da instituição' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument()
  })

  it('leva à recuperação pelo link "Esqueci minha senha"', async () => {
    // Arrange
    semSessao()
    renderizarRotas(rotas, '/entrar')
    await screen.findByRole('button', { name: 'Entrar' })

    // Act
    fireEvent.click(screen.getByRole('link', { name: 'Esqueci minha senha' }))

    // Assert
    expect(await screen.findByRole('button', { name: 'Enviar link' })).toBeInTheDocument()
  })

  it('#307 · mostra a versão do sistema no fim da tela', async () => {
    // Arrange
    semSessao({ 'GET /saude': [{ corpo: { situacao: 'ok', banco: 'ok', versao: '0.4.1' } }] })

    // Act
    renderizarRotas(rotas, '/entrar')

    // Assert
    expect(await screen.findByText('Versão 0.4.1')).toBeInTheDocument()
  })

  it('#311 · na homologação, mostra o número do último lançamento e o commit', async () => {
    // Arrange
    semSessao({ 'GET /saude': [{ corpo: { situacao: 'ok', banco: 'ok', versao: 'sha-5efc487' } }] })

    // Act
    renderizarRotas(rotas, '/entrar')

    // Assert
    expect(await screen.findByText(/^Versão \d+\.\d+\.\d+ · 5efc487$/)).toBeInTheDocument()
  })

  it('#307 · sem resposta da api, a tela abre sem a versão e sem erro', async () => {
    // Arrange
    semSessao({ 'GET /saude': [erro(503, 'Serviço indisponível.')] })

    // Act
    renderizarRotas(rotas, '/entrar')

    // Assert
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByText(/^Versão/)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
