import { cotacaoDaEntrega as cotacao } from '@elos/contratos'

import { ErroDaApi } from './erro-da-api.js'
import { validar } from './validar.js'

const COTACAO = {
  veiculo: 'moto',
  coleta: { cep: '60110000' },
  entrega: { cep: '60120000' },
}

describe('validar', () => {
  it('recusa o corpo inválido com o ErroDaApi e a mensagem dada', async () => {
    // Arrange
    const pipe = validar('Dados da cotação inválidos.')

    // Act
    const validacao = pipe.transform({ cep: 1 }, { type: 'body', schema: cotacao })

    // Assert
    await expect(validacao).rejects.toThrow(new ErroDaApi(400, 'Dados da cotação inválidos.'))
  })

  it('devolve o corpo válido', async () => {
    // Arrange
    const pipe = validar('Dados da cotação inválidos.')

    // Act
    const valor = await pipe.transform(COTACAO, { type: 'body', schema: cotacao })

    // Assert
    expect(valor).toEqual(COTACAO)
  })
})
