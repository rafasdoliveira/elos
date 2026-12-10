import { CanceledError } from 'axios'
import { z } from 'zod'

import { cancelar, falharSemResposta, responder, restaurarApi } from '@/testes/api-falsa'

import { buscar, ErroDaApi, mensagemDoErro } from './api'

const TRACE = '4bf92f3577b34da6a3ce929d0e0e4736'
const resposta = z.object({ ok: z.boolean() })

afterEach(restaurarApi)

describe('buscar', () => {
  it('devolve a resposta conferida pelo schema', async () => {
    // Arrange
    responder({ corpo: { ok: true } })

    // Act
    const dados = await buscar('/pedidos', resposta)

    // Assert
    expect(dados).toEqual({ ok: true })
  })

  it('troca o erro com corpo do contrato pela mensagem dele', async () => {
    // Arrange
    responder({
      status: 409,
      corpo: { status: 409, mensagem: 'Pedido já cancelado.', traceId: TRACE },
    })

    // Act
    const busca = buscar('/pedidos', resposta)

    // Assert
    await expect(busca).rejects.toEqual(new ErroDaApi(409, 'Pedido já cancelado.'))
  })

  it('erro sem o corpo do contrato sai com a mensagem genérica', async () => {
    // Arrange
    responder({ status: 502, corpo: '<html>Bad Gateway</html>' })

    // Act
    const busca = buscar('/pedidos', resposta)

    // Assert
    await expect(busca).rejects.toEqual(
      new ErroDaApi(502, 'Não foi possível falar com o simulador agora.'),
    )
  })

  it('sem resposta, o erro sai com o status 0', async () => {
    // Arrange
    falharSemResposta()

    // Act
    const busca = buscar('/pedidos', resposta)

    // Assert
    await expect(busca).rejects.toMatchObject({ status: 0 })
  })

  it('a consulta cancelada não vira ErroDaApi', async () => {
    // Arrange
    cancelar()

    // Act
    const busca = buscar('/pedidos', resposta)

    // Assert
    await expect(busca).rejects.toBeInstanceOf(CanceledError)
  })
})

describe('mensagemDoErro', () => {
  it('usa a mensagem do ErroDaApi', () => {
    // Act
    const mensagem = mensagemDoErro(new ErroDaApi(409, 'Pedido já cancelado.'))

    // Assert
    expect(mensagem).toBe('Pedido já cancelado.')
  })

  it('não mostra o erro cru de outra origem', () => {
    // Act
    const mensagem = mensagemDoErro(new TypeError('x is undefined'))

    // Assert
    expect(mensagem).toBe('Não foi possível concluir agora. Tente de novo em alguns minutos.')
  })
})
