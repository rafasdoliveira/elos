import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { ARQUIVO_DE_CONFIGURACAO, idsDaColuna, lerConfiguracao, nomeDaColuna } from './quadro.mjs'

const CONFIGURACAO = {
  dono: 'organizacao',
  numero: 3,
  campo: 'Status',
  colunas: { 'a-fazer': 'Todo', 'em-andamento': 'In progress', concluido: 'Done' },
}

const CAMPOS = [
  { id: 'campo-titulo', name: 'Title', type: 'ProjectV2Field' },
  {
    id: 'campo-status',
    name: 'Status',
    type: 'ProjectV2SingleSelectField',
    options: [
      { id: 'op-todo', name: 'Todo' },
      { id: 'op-andamento', name: 'In progress' },
      { id: 'op-done', name: 'Done' },
    ],
  },
]

describe('lerConfiguracao', () => {
  it('aceita o arquivo do repositório', () => {
    // Act
    const configuracao = lerConfiguracao(readFileSync(ARQUIVO_DE_CONFIGURACAO, 'utf8'))

    // Assert
    assert.deepEqual(Object.keys(configuracao.colunas), ['a-fazer', 'em-andamento', 'concluido'])
  })

  for (const [descricao, mudanca] of [
    ['sem dono', { dono: '' }],
    ['com número que não é inteiro', { numero: '3' }],
    ['sem campo', { campo: undefined }],
    ['sem colunas', { colunas: {} }],
    ['com coluna sem nome', { colunas: { 'a-fazer': '' } }],
  ]) {
    it(`recusa configuração ${descricao}`, () => {
      // Arrange
      const texto = JSON.stringify({ ...CONFIGURACAO, ...mudanca })

      // Act
      const ler = () => lerConfiguracao(texto)

      // Assert
      assert.throws(ler)
    })
  }
})

describe('nomeDaColuna', () => {
  it('troca a chave pelo nome da opção no quadro', () => {
    // Act
    const nome = nomeDaColuna(CONFIGURACAO, 'em-andamento')

    // Assert
    assert.equal(nome, 'In progress')
  })

  it('recusa chave desconhecida listando as válidas', () => {
    // Act
    const trocar = () => nomeDaColuna(CONFIGURACAO, 'revisao')

    // Assert
    assert.throws(trocar, /a-fazer, em-andamento, concluido/)
  })
})

describe('idsDaColuna', () => {
  it('acha os ids do campo e da opção pelo nome', () => {
    // Act
    const ids = idsDaColuna(CAMPOS, 'Status', 'In progress')

    // Assert
    assert.deepEqual(ids, { campo: 'campo-status', opcao: 'op-andamento' })
  })

  it('recusa campo que não é de seleção', () => {
    // Act
    const achar = () => idsDaColuna(CAMPOS, 'Title', 'Todo')

    // Assert
    assert.throws(achar, /campo de seleção "Title"/)
  })

  it('recusa opção que o campo não tem', () => {
    // Act
    const achar = () => idsDaColuna(CAMPOS, 'Status', 'Em revisão')

    // Assert
    assert.throws(achar, /Opções: Todo, In progress, Done/)
  })
})
