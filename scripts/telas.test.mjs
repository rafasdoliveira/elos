import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chaveDaApi, respostaDaApi } from './telas.mjs'

test('a chave da api tira o prefixo /api e sobe o método', () => {
  assert.equal(chaveDaApi('get', '/api/admin/ofertas'), 'GET /admin/ofertas')
})

test('sem sessão, a api simulada responde 401', () => {
  const resposta = respostaDaApi('publico', 'GET /auth/sessao')

  assert.equal(resposta?.status, 401)
})

test('com sessão, a api simulada devolve o perfil da captura', () => {
  const resposta = respostaDaApi('instituicao', 'GET /auth/sessao')

  assert.deepEqual(resposta, { corpo: { perfil: 'instituicao' } })
})

test('rota fora do mapa fica sem resposta, para o comando avisar', () => {
  assert.equal(respostaDaApi('admin', 'GET /rota-que-nao-existe'), undefined)
})
