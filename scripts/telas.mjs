#!/usr/bin/env node
// Captura as telas do web em 360, 768 e 1440 px com a api simulada por interceptação de /api
// (ADR-035). Falha quando uma tela tem rolagem lateral em 360 px. Roda com `pnpm telas`.

import { spawn, spawnSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const PORTA = 5199
const URL_BASE = `http://localhost:${PORTA}`
const LARGURAS = [
  { largura: 360, altura: 800 },
  { largura: 768, altura: 1024 },
  { largura: 1440, altura: 900 },
]

const ID = {
  conexao: '7d3c1f9e-2b4a-4c8d-9e6f-1a2b3c4d5e6f',
  oferta: '0f1e2d3c-4b5a-4968-8776-655443322110',
  oferta2: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
  oferta3: '2b3c4d5e-6f70-4b8c-9d0e-1f2a3b4c5d6e',
  necessidade: 'a06f4c2b-5e7d-4f1a-8b92-4d5e6f708192',
  necessidade2: 'b1704d3c-6f8e-4a2b-9ca3-5e6f708192a3',
  proposta: '9f5e3b1a-4d6c-4e0f-9a81-3c4d5e6f7081',
  cadastro: 'c2815e4d-7f9a-4b2c-8d3e-6f708192a3b4',
  cadastro2: 'd3926f5e-8a0b-4c3d-9e4f-708192a3b4c5',
  denuncia: 'e4a3706f-9b1c-4d4e-8f50-8192a3b4c5d6',
  mensagem: 'f5b48170-0c2d-4e5f-9061-92a3b4c5d6e7',
  admin: 'a6c59281-1d3e-4f60-8172-a3b4c5d6e7f8',
  admin2: 'b7d6a392-2e4f-4071-9283-b4c5d6e7f809',
  mudanca: 'c8e7b4a3-3f50-4182-a394-c5d6e7f8091a',
}

// Uma linha por tela: a rota e o nome do arquivo. A sessão vem da api simulada, sem login de verdade
const TELAS = {
  publico: [
    ['/', 'apresentacao'],
    ['/entrar', 'entrar'],
    ['/cadastro', 'cadastro'],
    ['/termos', 'termos'],
    ['/situacao', 'situacao'],
  ],
  empresa: [
    ['/doador', 'painel'],
    ['/doador/ofertas/nova', 'nova-oferta'],
    ['/doador/entregas', 'entregas'],
  ],
  instituicao: [
    ['/instituicao', 'painel'],
    ['/instituicao/necessidades', 'necessidades'],
    ['/instituicao/necessidades/nova', 'nova-necessidade'],
    ['/instituicao/propostas', 'propostas'],
    [`/instituicao/propostas/${ID.proposta}`, 'proposta'],
  ],
  admin: [
    ['/admin', 'aprovacoes'],
    ['/admin/auditoria', 'auditoria'],
    [`/admin/auditoria/conexoes/${ID.conexao}`, 'auditoria-da-conexao'],
    ['/admin/administradores', 'administradores'],
    ['/admin/pontuacao', 'pontuacao'],
    ['/admin/denuncias', 'denuncias'],
    [`/admin/denuncias/${ID.denuncia}`, 'denuncia'],
  ],
}

export function chaveDaApi(metodo, caminho) {
  return `${metodo.toUpperCase()} ${caminho.replace(/^\/api/, '')}`
}

async function principal() {
  const saida = process.env.ELOS_TELAS_SAIDA ?? join(tmpdir(), 'elos-telas')
  construirContratos()
  const servidor = iniciarWeb()
  const semResposta = new Map()
  const falhas = []
  try {
    await esperarServidor(servidor)
    // O Playwright só é carregado na captura: assim o módulo pode ser importado pelos testes
    // dos scripts, que rodam no CI sem as dependências instaladas
    const { chromium } = await import('playwright')
    const navegador = await chromium.launch()
    try {
      for (const { largura, altura } of LARGURAS) {
        for (const [perfil, telas] of Object.entries(TELAS)) {
          const contexto = await navegador.newContext({
            viewport: { width: largura, height: altura },
            locale: 'pt-BR',
            timezoneId: 'America/Fortaleza',
            serviceWorkers: 'block',
          })
          await simularApi(contexto, perfil, semResposta)
          const pagina = await contexto.newPage()
          pagina.on('pageerror', (erro) => {
            console.error(`erro na tela ${perfil} ${largura}px: ${erro.message}`)
          })
          for (const [rota, nome] of telas) {
            await pagina.goto(URL_BASE + rota, { waitUntil: 'networkidle' })
            await pagina.evaluate(() => document.fonts.ready)
            await conferirPagina(pagina, `${perfil} ${rota}`)
            const pasta = join(saida, String(largura), perfil)
            await mkdir(pasta, { recursive: true })
            await pagina.screenshot({ path: join(pasta, `${nome}.png`), fullPage: true })
            if (largura === 360 && (await temRolagemLateral(pagina))) {
              falhas.push(`${perfil} ${rota}`)
            }
          }
          await contexto.close()
        }
      }
    } finally {
      await navegador.close()
    }
  } finally {
    encerrarWeb(servidor)
  }

  if (semResposta.size > 0) {
    console.warn('\nEndpoints sem resposta na api simulada (a tela pode ter mostrado erro):')
    for (const [chave, rotas] of semResposta) {
      console.warn(`  ${chave} — ${[...rotas].join(', ')}`)
    }
  }
  console.log(`\nCapturas em ${saida}`)
  if (falhas.length > 0) {
    console.error('\nRolagem lateral em 360 px:')
    for (const falha of falhas) console.error(`  ${falha}`)
    process.exitCode = 1
    return
  }
  console.log('Nenhuma tela com rolagem lateral em 360 px.')
}

function construirContratos() {
  const contratos = join(import.meta.dirname, '..', 'packages', 'contratos')
  const tsc = createRequire(join(contratos, 'package.json')).resolve('typescript/bin/tsc')
  const resultado = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json'], {
    cwd: contratos,
    stdio: 'inherit',
  })
  if (resultado.status !== 0) throw new Error('A build de @elos/contratos falhou.')
}

// O web importa @elos/contratos do dist: sem a build, o Vite mostra a sobreposição de erro e a
// captura sairia igual em todas as telas
async function conferirPagina(pagina, tela) {
  const erro = await pagina.evaluate(() => {
    const sobreposicao = document.querySelector('vite-error-overlay')
    return sobreposicao?.shadowRoot?.textContent ?? ''
  })
  if (erro) throw new Error(`A tela ${tela} não carregou:\n${erro}`)
}

function iniciarWeb() {
  const raiz = join(import.meta.dirname, '..')
  const argumentos = ['--filter', '@elos/web', 'exec', 'vite', '--port', String(PORTA), '--strictPort']
  const opcoes = { cwd: raiz, stdio: ['ignore', 'ignore', 'pipe'] }
  // No Windows, o Node 24 não inicia um .cmd direto; o cmd.exe faz a ponte
  if (process.platform === 'win32') {
    const comando = `pnpm ${argumentos.join(' ')}`
    return spawn(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', comando], opcoes)
  }
  return spawn('pnpm', argumentos, opcoes)
}

function encerrarWeb(servidor) {
  if (process.platform === 'win32' && servidor.pid) {
    spawn('taskkill', ['/pid', String(servidor.pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  servidor.kill()
}

async function esperarServidor(servidor) {
  const inicio = Date.now()
  let erro = ''
  servidor.stderr?.on('data', (pedaco) => {
    erro += pedaco.toString()
  })
  while (Date.now() - inicio < 60_000) {
    try {
      const resposta = await fetch(URL_BASE)
      if (resposta.ok) return
    } catch {
      // O servidor ainda não subiu
    }
    await new Promise((resolver) => setTimeout(resolver, 250))
  }
  throw new Error(`O web não subiu em ${URL_BASE}.\n${erro}`)
}

async function simularApi(contexto, perfil, semResposta) {
  await contexto.route('**/api/**', async (rota) => {
    const requisicao = rota.request()
    const url = new URL(requisicao.url())
    const chave = chaveDaApi(requisicao.method(), url.pathname)
    const resposta = respostaDaApi(perfil, chave)
    if (!resposta) {
      const rotas = semResposta.get(chave) ?? new Set()
      rotas.add(`${perfil}:${url.pathname}`)
      semResposta.set(chave, rotas)
      await rota.fulfill({
        status: 404,
        json: { status: 404, mensagem: 'Não encontrado.', traceId: 'captura' },
      })
      return
    }
    await rota.fulfill({ status: resposta.status ?? 200, json: resposta.corpo })
  })
}

export function respostaDaApi(perfil, chave) {
  if (chave === 'GET /auth/sessao') {
    return perfil === 'publico'
      ? { status: 401, corpo: { status: 401, mensagem: 'Sessão expirada.', traceId: 'captura' } }
      : { corpo: { perfil } }
  }
  if (chave === 'POST /auth/renovar') {
    return { status: 401, corpo: { status: 401, mensagem: 'Sessão expirada.', traceId: 'captura' } }
  }
  const corpo = RESPOSTAS[chave]
  return corpo === undefined ? undefined : { corpo }
}

async function temRolagemLateral(pagina) {
  return pagina.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

const EM = '2026-12-11T12:00:00.000Z'

const COMPONENTES = [
  { nome: 'Prioridade', nota: 100, frase: 'A instituição marcou esta necessidade como alta.' },
  { nome: 'Urgência', nota: 86, frase: 'A validade vence em 3 dias.' },
  { nome: 'Proximidade', nota: 100, frase: 'A instituição fica no mesmo bairro.' },
  { nome: 'Equidade', nota: 70, frase: 'A instituição recebeu 2 doações nos últimos 30 dias.' },
]

const RESPOSTAS = {
  'GET /saude': { situacao: 'ok', banco: 'ok', versao: 'local' },

  'GET /impacto': {
    mes: { emFormacao: true },
    total: {
      emFormacao: false,
      doacoes: 128,
      instituicoes: 9,
      doadores: 14,
      categorias: [
        { categoria: 'alimentos', kg: 420.5 },
        { categoria: 'higiene', kg: 38 },
        { categoria: 'limpeza', kg: 22.4 },
        { categoria: 'outros' },
      ],
    },
    atualizadoEm: EM,
  },
  'GET /impacto/doador': {
    mes: { doacoes: 2, categorias: [{ categoria: 'alimentos', kg: 12 }] },
    total: {
      doacoes: 18,
      categorias: [
        { categoria: 'alimentos', kg: 96.5 },
        { categoria: 'higiene', kg: 8 },
      ],
    },
  },
  'GET /impacto/instituicao': {
    mes: { doacoes: 3, categorias: [{ categoria: 'alimentos', kg: 18 }] },
    total: {
      doacoes: 24,
      categorias: [
        { categoria: 'alimentos', kg: 140 },
        { categoria: 'limpeza', kg: 12 },
      ],
    },
  },

  'GET /ofertas': [
    {
      id: ID.oferta,
      produto: 'Pão francês',
      categoria: 'alimentos',
      validade: '2026-12-20',
      itens: 2,
      modo: 'moto',
      situacao: 'disponivel',
    },
    {
      id: ID.oferta2,
      produto: 'Álcool em gel',
      categoria: 'higiene',
      validade: '2026-12-28',
      itens: 1,
      modo: 'carro',
      situacao: 'em-proposta',
    },
    {
      id: ID.oferta3,
      produto: 'Arroz',
      categoria: 'alimentos',
      validade: '2026-12-18',
      itens: 3,
      modo: 'retirada',
      situacao: 'conectada',
      codigoDaEntrega: 'ENT-AB12',
    },
  ],
  'GET /ofertas/chegadas': [
    {
      oferta: ID.oferta3,
      produto: 'Arroz',
      forma: 'entrega',
      codigo: 'ENT-AB12',
      situacao: 'entregador-designado',
    },
    {
      oferta: ID.oferta2,
      produto: 'Álcool em gel',
      forma: 'retirada',
      retiradaEm: '2026-12-10T18:00:00.000Z',
    },
  ],

  'GET /necessidades/frente': { frente: 'alimentacao' },
  'GET /necessidades': [
    {
      id: ID.necessidade,
      descricao: 'Arroz e feijão',
      categoria: 'alimentos',
      quantidade: 60,
      atendido: 20,
      unidade: 'kg',
      prioridade: 'alta',
      dataLimite: '2026-12-31',
      situacao: 'em-andamento',
      criadaEm: EM,
      encerradaEm: null,
      motivoDoEncerramento: null,
    },
    {
      id: ID.necessidade2,
      descricao: 'Materiais de limpeza',
      categoria: 'limpeza',
      quantidade: 30,
      atendido: 0,
      unidade: 'pacotes',
      prioridade: 'media',
      dataLimite: null,
      situacao: 'aberta',
      criadaEm: EM,
      encerradaEm: null,
      motivoDoEncerramento: null,
    },
  ],

  'GET /propostas': [
    {
      id: ID.proposta,
      produto: 'Pão francês',
      categoria: 'alimentos',
      situacao: 'aceita',
      prazo: '2026-12-12T18:00:00.000Z',
      retiradaEm: '2026-12-11T18:00:00.000Z',
    },
    {
      id: ID.conexao,
      produto: 'Álcool em gel',
      categoria: 'higiene',
      situacao: 'pendente',
      prazo: '2026-12-12T12:00:00.000Z',
    },
  ],
  [`GET /propostas/${ID.proposta}`]: {
    id: ID.proposta,
    produto: 'Pão francês',
    categoria: 'alimentos',
    situacao: 'aceita',
    prazo: '2026-12-12T18:00:00.000Z',
    itens: 2,
    validade: '2026-12-20',
    distancia: 'A instituição fica no mesmo bairro.',
    necessidade: { descricao: 'Arroz e feijão', falta: 40, unidade: 'kg' },
    pontuacao: 88,
    componentes: COMPONENTES,
    enderecoDeRetirada: 'Rua Exemplo, 100 - Centro',
    codigoDeRetirada: 'ABC234',
    quantidadeAceita: 8,
    chegada: 'retirada',
  },
  [`GET /propostas/${ID.proposta}/mensagens`]: [
    {
      id: ID.mensagem,
      autor: 'instituicao',
      texto: 'Pode ser às 15h?',
      enviadaEm: EM,
      denunciada: false,
      removida: false,
    },
    {
      id: ID.oferta2,
      autor: 'doador',
      texto: 'Combinado, às 15h.',
      enviadaEm: EM,
      denunciada: false,
      removida: false,
    },
  ],

  'GET /cadastros/pendentes': [
    {
      id: ID.cadastro,
      razaoSocial: 'PADARIA EXEMPLO LTDA',
      cnpj: '11222333000181',
      enviadoEm: EM,
      consulta: 'feita',
      tipo: 'doador',
      frente: null,
    },
    {
      id: ID.cadastro2,
      razaoSocial: 'PROJETO SEMEAR',
      cnpj: '22333444000182',
      enviadoEm: EM,
      consulta: 'feita',
      tipo: 'instituicao',
      frente: 'saude',
    },
  ],

  'GET /admins': [
    { id: ID.admin, email: 'admin@elos.test', situacao: 'ativo', voce: true },
    { id: ID.admin2, email: 'novo.admin@elos.test', situacao: 'convite-pendente', voce: false },
  ],

  'GET /pontuacao': {
    pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
    prazoPereciveisHoras: 2,
    prazoDemaisHoras: 24,
    digitosDoCep: 2,
    versao: null,
  },
  'GET /pontuacao/historico': [
    {
      id: ID.mudanca,
      em: EM,
      email: 'admin@elos.test',
      campos: [{ campo: 'prioridade', de: 30, para: 40 }],
    },
  ],

  'GET /denuncias': [
    {
      id: ID.denuncia,
      criadaEm: EM,
      motivo: 'identificacao',
      denunciante: 'instituicao',
      trecho: 'Sou da padaria do centro, me liga...',
      conexao: '9F5E3B1A',
      encerramento: null,
    },
  ],
  [`GET /denuncias/${ID.denuncia}`]: {
    id: ID.denuncia,
    criadaEm: EM,
    motivo: 'identificacao',
    denunciante: 'instituicao',
    trecho: 'Sou da padaria do centro, me liga...',
    conexao: '9F5E3B1A',
    encerramento: null,
    comentario: 'A pessoa tentou dizer quem era.',
    mensagemId: ID.mensagem,
    conversa: [
      {
        id: ID.mensagem,
        autor: 'doador',
        texto: 'Sou da padaria do centro, me liga...',
        enviadaEm: EM,
        denunciada: true,
        removida: false,
      },
      {
        id: ID.oferta2,
        autor: 'instituicao',
        texto: 'Pode ser às 15h?',
        enviadaEm: EM,
        denunciada: false,
        removida: false,
      },
    ],
  },

  'GET /admin/ofertas': [
    {
      id: ID.oferta,
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
      produto: 'Pão francês',
      categoria: 'alimentos',
      situacao: 'disponivel',
      validade: '2026-12-20',
      criadaEm: EM,
    },
    {
      id: ID.oferta2,
      doador: { razaoSocial: 'MERCADO EXEMPLO LTDA', cnpj: '33444555000183' },
      produto: 'Álcool em gel',
      categoria: 'higiene',
      situacao: 'em-proposta',
      validade: '2026-12-28',
      criadaEm: EM,
    },
  ],
  'GET /admin/necessidades': [
    {
      id: ID.necessidade,
      instituicao: { razaoSocial: 'PROJETO SEMEAR', cnpj: '22333444000182' },
      descricao: 'Arroz e feijão',
      categoria: 'alimentos',
      prioridade: 'alta',
      quantidade: 60,
      atendido: 20,
      unidade: 'kg',
      situacao: 'em-andamento',
      criadaEm: EM,
    },
  ],
  'GET /admin/conexoes': [
    {
      id: ID.conexao,
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
      produto: 'Pão francês',
      instituicao: { razaoSocial: 'PROJETO SEMEAR', cnpj: '22333444000182' },
      necessidade: { descricao: 'Arroz e feijão' },
      situacao: 'aceita',
      prazo: '2026-12-12T18:00:00.000Z',
      criadaEm: EM,
      chegada: 'retirada',
      retiradaEm: '2026-12-11T18:00:00.000Z',
    },
  ],
  [`GET /admin/conexoes/${ID.conexao}`]: {
    conexao: {
      id: ID.conexao,
      doador: { razaoSocial: 'PADARIA EXEMPLO LTDA', cnpj: '11222333000181' },
      produto: 'Pão francês',
      instituicao: { razaoSocial: 'PROJETO SEMEAR', cnpj: '22333444000182' },
      necessidade: {
        id: ID.necessidade,
        descricao: 'Arroz e feijão',
        categoria: 'alimentos',
        prioridade: 'alta',
        quantidade: 60,
        atendido: 20,
        unidade: 'kg',
      },
      situacao: 'aceita',
      prazo: '2026-12-12T18:00:00.000Z',
      criadaEm: EM,
      chegada: 'retirada',
      retiradaEm: '2026-12-11T18:00:00.000Z',
      oferta: {
        id: ID.oferta,
        produto: 'Pão francês',
        categoria: 'alimentos',
        validade: '2026-12-20',
      },
      respondidaEm: '2026-12-11T13:00:00.000Z',
      devolvidaEm: null,
    },
    pontuacao: {
      total: 88,
      componentes: COMPONENTES,
      pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
    },
    anteriores: [
      {
        instituicao: 'INSTITUTO ANTERIOR',
        situacao: 'expirada',
        em: '2026-12-10T12:00:00.000Z',
      },
    ],
    linhaDoTempo: [
      { em: '2026-12-11T12:00:00.000Z', texto: 'Proposta criada' },
      { em: '2026-12-11T13:00:00.000Z', texto: 'Proposta aceita' },
      { em: '2026-12-11T13:00:00.000Z', texto: 'Retirada escolhida' },
      { em: '2026-12-11T18:00:00.000Z', texto: 'Retirada concluída' },
    ],
    conversa: [
      {
        id: ID.mensagem,
        autor: 'instituicao',
        texto: 'Pode ser às 15h?',
        enviadaEm: EM,
        removida: false,
      },
    ],
  },
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  principal().catch((erro) => {
    console.error(erro)
    process.exitCode = 1
  })
}
