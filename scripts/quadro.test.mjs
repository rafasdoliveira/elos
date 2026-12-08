import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  ARQUIVO_DE_CONFIGURACAO,
  argumentosDoValor,
  campoDoQuadro,
  escolherIteracao,
  lerConfiguracao,
  lerValores,
  nomeDaColuna,
  normalizarCampos,
} from './quadro.mjs'

const CONFIGURACAO = {
  dono: 'organizacao',
  numero: 3,
  campo: 'Status',
  colunas: { 'a-fazer': 'Todo', 'em-andamento': 'In progress', concluido: 'Done' },
  campos: { prioridade: 'Priority', tamanho: 'Size', inicio: 'Start date' },
}

const ITERACOES = [
  { id: 'it-2', title: 'Iteration 2', startDate: '2026-12-18', duration: 14 },
  { id: 'it-1', title: 'Iteration', startDate: '2026-12-04', duration: 14 },
]

// Formato da resposta GraphQL: campos sem tipo conhecido vêm como objeto vazio
const NOS = [
  {},
  { id: 'campo-status', name: 'Status', dataType: 'SINGLE_SELECT', options: [{ id: 'op-todo', name: 'Todo' }] },
  { id: 'campo-prioridade', name: 'Priority', dataType: 'SINGLE_SELECT', options: [{ id: 'op-p1', name: 'P1' }] },
  { id: 'campo-estimativa', name: 'Estimate', dataType: 'NUMBER' },
  { id: 'campo-inicio', name: 'Start date', dataType: 'DATE' },
  { id: 'campo-iteracao', name: 'Iteration', dataType: 'ITERATION', configuration: { iterations: ITERACOES } },
  { id: 'campo-nota', name: 'Nota', dataType: 'TEXT' },
  { id: 'campo-titulo', name: 'Title', dataType: 'TITLE' },
]
const CAMPOS = normalizarCampos(NOS)
const campo = (nome) => campoDoQuadro(CAMPOS, nome)
const HOJE = '2026-12-10'

describe('lerConfiguracao', () => {
  it('aceita o arquivo do repositório, com colunas e campos', () => {
    // Act
    const configuracao = lerConfiguracao(readFileSync(ARQUIVO_DE_CONFIGURACAO, 'utf8'))

    // Assert
    assert.deepEqual(Object.keys(configuracao.colunas), ['a-fazer', 'em-andamento', 'concluido'])
    assert.equal(configuracao.campos.prioridade, 'Priority')
  })

  it('aceita configuração sem campos', () => {
    // Arrange
    const { campos, ...semCampos } = CONFIGURACAO

    // Act
    const configuracao = lerConfiguracao(JSON.stringify(semCampos))

    // Assert
    assert.deepEqual(configuracao.campos, {})
  })

  for (const [descricao, mudanca] of [
    ['sem dono', { dono: '' }],
    ['com número que não é inteiro', { numero: '3' }],
    ['sem campo de coluna', { campo: undefined }],
    ['sem colunas', { colunas: {} }],
    ['com coluna sem nome', { colunas: { 'a-fazer': '' } }],
    ['com campo sem nome', { campos: { prioridade: '' } }],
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

describe('lerValores', () => {
  it('lê os pares --campo valor na ordem', () => {
    // Act
    const valores = lerValores(['--prioridade', 'P1', '--tamanho', 'M'], CONFIGURACAO)

    // Assert
    assert.deepEqual(valores, [
      { chave: 'prioridade', valor: 'P1' },
      { chave: 'tamanho', valor: 'M' },
    ])
  })

  it('recusa campo desconhecido listando os válidos', () => {
    // Act
    const ler = () => lerValores(['--cor', 'azul'], CONFIGURACAO)

    // Assert
    assert.throws(ler, /--prioridade, --tamanho, --inicio/)
  })

  it('recusa campo sem valor', () => {
    // Act
    const ler = () => lerValores(['--prioridade', '--tamanho', 'M'], CONFIGURACAO)

    // Assert
    assert.throws(ler, /Falta o valor de --prioridade/)
  })
})

describe('campoDoQuadro', () => {
  it('ignora os campos sem id e acha pelo nome', () => {
    // Act
    const achado = campoDoQuadro(CAMPOS, 'Estimate')

    // Assert
    assert.deepEqual(achado, {
      id: 'campo-estimativa',
      nome: 'Estimate',
      tipo: 'NUMBER',
      opcoes: [],
      iteracoes: [],
    })
  })

  it('recusa campo que o quadro não tem', () => {
    // Act
    const achar = () => campoDoQuadro(CAMPOS, 'Size')

    // Assert
    assert.throws(achar, /não tem o campo "Size"/)
  })
})

describe('escolherIteracao', () => {
  for (const [valor, esperada] of [
    ['atual', 'it-1'],
    ['proxima', 'it-2'],
    ['iteration 2', 'it-2'],
  ]) {
    it(`escolhe "${valor}"`, () => {
      // Act
      const iteracao = escolherIteracao(ITERACOES, valor, HOJE)

      // Assert
      assert.equal(iteracao.id, esperada)
    })
  }

  it('troca de iteração no dia em que a anterior termina', () => {
    // Act
    const iteracao = escolherIteracao(ITERACOES, 'atual', '2026-12-18')

    // Assert
    assert.equal(iteracao.id, 'it-2')
  })

  it('recusa quando não há iteração em andamento', () => {
    // Act
    const escolher = () => escolherIteracao(ITERACOES, 'atual', '2027-03-01')

    // Assert
    assert.throws(escolher, /Iteration, Iteration 2/)
  })
})

describe('argumentosDoValor', () => {
  for (const [descricao, nome, valor, esperado] of [
    ['opção, sem diferenciar maiúsculas', 'Priority', 'p1', ['--single-select-option-id', 'op-p1']],
    ['número com vírgula', 'Estimate', '2,5', ['--number', '2.5']],
    ['data', 'Start date', '2026-12-20', ['--date', '2026-12-20']],
    ['data de hoje', 'Start date', 'hoje', ['--date', HOJE]],
    ['iteração atual', 'Iteration', 'atual', ['--iteration-id', 'it-1']],
    ['texto', 'Nota', 'revisar com o cliente', ['--text', 'revisar com o cliente']],
    ['limpar', 'Priority', 'limpar', ['--clear']],
  ]) {
    it(`grava ${descricao}`, () => {
      // Act
      const argumentos = argumentosDoValor(campo(nome), valor, HOJE)

      // Assert
      assert.deepEqual(argumentos, ['--field-id', campo(nome).id, ...esperado])
    })
  }

  for (const [descricao, nome, valor, erro] of [
    ['opção que não existe', 'Priority', 'P9', /Opções: P1/],
    ['número inválido', 'Estimate', 'três', /não é um número/],
    ['data impossível', 'Start date', '2026-02-30', /AAAA-MM-DD/],
    ['campo de tipo não suportado', 'Title', 'x', /não é preenchido/],
  ]) {
    it(`recusa ${descricao}`, () => {
      // Act
      const converter = () => argumentosDoValor(campo(nome), valor, HOJE)

      // Assert
      assert.throws(converter, erro)
    })
  }
})
