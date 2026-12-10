import type {
  DetalheDoPedidoDoOperador,
  PedidosDoOperador,
  RespostaDoPedidoDeEntrega,
} from '@elos/contratos'
import request from 'supertest'

import { WebhooksService } from '../src/modulos/webhooks/webhooks.service.js'
import {
  type Ambiente,
  chamar,
  comoOperador,
  entrar,
  limparBanco,
  pedir,
  SENHA_DO_OPERADOR,
  subir,
  zerarLimiteDeEntrada as zerarLimite,
} from './apoio.js'

const MINUTO = 60 * 1000

describe('painel do operador (e2e, SPEC-024)', () => {
  let ambiente: Ambiente
  let cookie: string

  beforeAll(async () => {
    ambiente = await subir()
  })

  beforeEach(async () => {
    await limparBanco(ambiente.prisma)
    zerarLimiteDeEntrada()
    cookie = await entrar(ambiente.app)
    ambiente.logs.length = 0
  })

  afterEach(() => vi.restoreAllMocks())

  afterAll(() => ambiente.app.close())

  function zerarLimiteDeEntrada(): void {
    zerarLimite(ambiente.app)
  }

  function http() {
    return request(ambiente.app.getHttpServer())
  }

  function operador() {
    return comoOperador(ambiente.app, cookie)
  }

  async function detalhe(id: string): Promise<DetalheDoPedidoDoOperador> {
    const resposta = await operador().get(`/operador/pedidos/${id}`)
    return resposta.body as DetalheDoPedidoDoOperador
  }

  async function situacao(id: string): Promise<string> {
    return (await detalhe(id)).situacao
  }

  function acoes(): string[] {
    return ambiente.logs
      .map((linha) => (JSON.parse(linha) as { acao?: string }).acao)
      .filter((acao): acao is string => acao !== undefined)
  }

  describe('entrar e sair', () => {
    it('CA-1 · entra com o usuário e a senha do operador e recebe o cookie da sessão', async () => {
      // Act
      const resposta = await http()
        .post('/operador/sessao')
        .send({ usuario: 'operador', senha: SENHA_DO_OPERADOR })

      // Assert
      expect(resposta.status).toBe(200)
      const [sessao] = resposta.get('Set-Cookie') ?? []
      expect(sessao).toMatch(/^operador=[^;]+;/)
      expect(sessao).toMatch(/HttpOnly/i)
      expect(sessao).toMatch(/SameSite=Strict/i)
      expect(sessao).toMatch(/Max-Age=28800/)
      expect(sessao).toMatch(/Path=\/operador/)
    })

    it('CA-1 · com o cookie, a sessão responde com o usuário', async () => {
      // Act
      const resposta = await operador().get('/operador/sessao')

      // Assert
      expect(resposta.status).toBe(200)
      expect(resposta.body).toEqual({ usuario: 'operador' })
    })

    it.each([
      ['a senha errada', { usuario: 'operador', senha: 'outra-senha' }],
      ['o usuário errado', { usuario: 'outro', senha: SENHA_DO_OPERADOR }],
    ])('CA-2 · com %s responde 401 com "Usuário ou senha incorretos."', async (_caso, dados) => {
      // Act
      const resposta = await http().post('/operador/sessao').send(dados)

      // Assert
      expect(resposta.status).toBe(401)
      expect(resposta.body).toMatchObject({ mensagem: 'Usuário ou senha incorretos.' })
      expect(resposta.get('Set-Cookie')).toBeUndefined()
    })

    it('CA-3 · a 11ª tentativa em 15 minutos responde 429', async () => {
      // Arrange
      zerarLimiteDeEntrada()
      for (let i = 0; i < 10; i++) {
        await http().post('/operador/sessao').send({ usuario: 'operador', senha: 'errada' })
      }

      // Act
      const resposta = await http()
        .post('/operador/sessao')
        .send({ usuario: 'operador', senha: SENHA_DO_OPERADOR })

      // Assert
      expect(resposta.status).toBe(429)
      expect(resposta.body).toMatchObject({
        mensagem: 'Muitas tentativas. Tente de novo em alguns minutos.',
      })
    })

    it.each([
      ['sem cookie', () => http().get('/operador/pedidos')],
      [
        'só com a chave de API do provedor',
        () =>
          http()
            .get('/operador/pedidos')
            .set('Authorization', `Bearer ${process.env.SIMULADOR_CHAVE_DE_API}`),
      ],
      [
        'com um cookie inventado',
        () => http().get('/operador/pedidos').set('Cookie', 'operador=x'),
      ],
    ])('CA-4 · a chamada %s responde 401', async (_caso, chamada) => {
      // Act
      const resposta = await chamada()

      // Assert
      expect(resposta.status).toBe(401)
    })

    it('CA-4 · com a sessão vencida responde 401', async () => {
      // Arrange
      await ambiente.prisma.sessaoDoOperador.updateMany({
        data: { expiraEm: new Date(Date.now() - MINUTO) },
      })

      // Act
      const resposta = await operador().get('/operador/pedidos')

      // Assert
      expect(resposta.status).toBe(401)
    })

    it('CA-4 · o cookie do operador não abre a API do provedor', async () => {
      // Act
      const resposta = await operador().get('/pedidos/ENT-K7Q2')

      // Assert
      expect(resposta.status).toBe(401)
    })

    it('CA-6 · sair responde 204 e apaga o cookie', async () => {
      // Act
      const saida = await http().delete('/operador/sessao').set('Cookie', cookie)

      // Assert
      expect(saida.status).toBe(204)
      expect(saida.get('Set-Cookie')?.[0]).toMatch(/^operador=;/)
    })

    it('CA-6 · depois de sair, a sessão deixa de valer', async () => {
      // Arrange
      await http().delete('/operador/sessao').set('Cookie', cookie)

      // Act
      const resposta = await operador().get('/operador/pedidos')

      // Assert
      expect(resposta.status).toBe(401)
    })

    it.each([
      ['DELETE', '/operador/sessao'],
      ['POST', '/operador/avisos/00000000-0000-4000-8000-000000000000/reenvio'],
      ['POST', '/operador/pedidos/ENT-ZZZZ/sem-entregador'],
    ] as const)(
      'CA-7 · %s %s com Origin de outro endereço responde 403',
      async (metodo, caminho) => {
        // Act
        const resposta = await http()
          [metodo === 'DELETE' ? 'delete' : 'post'](caminho)
          .set('Cookie', cookie)
          .set('Host', 'painel.exemplo.test')
          .set('Origin', 'https://outro.exemplo.test')

        // Assert
        expect(resposta.status).toBe(403)
      },
    )

    it('CA-7 · a chamada que altera dados com Origin de outro endereço responde 403 e nada muda', async () => {
      // Arrange
      const pedido = await pedir(ambiente.app)

      // Act
      const resposta = await operador()
        .post(`/operador/pedidos/${pedido.id}/avanco`)
        .set('Host', 'painel.exemplo.test')
        .set('Origin', 'https://outro.exemplo.test')

      // Assert
      expect(resposta.status).toBe(403)
      expect(await situacao(pedido.id)).toBe('recebido')
    })

    it('CA-7 · com o Origin do próprio painel a chamada passa', async () => {
      // Arrange
      const pedido = await pedir(ambiente.app)

      // Act
      const resposta = await operador()
        .post(`/operador/pedidos/${pedido.id}/avanco`)
        .set('Host', 'painel.exemplo.test')
        .set('Origin', 'https://painel.exemplo.test')

      // Assert
      expect(resposta.status).toBe(200)
    })
  })

  describe('pedidos', () => {
    it('CA-9 · lista do mais novo para o mais antigo, sem endereço nem contato', async () => {
      // Arrange
      const antigo = await pedir(ambiente.app)
      const novo = await pedir(ambiente.app)
      await ambiente.prisma.pedido.update({
        where: { id: antigo.id },
        data: { recebidoEm: new Date(Date.now() - 60 * MINUTO) },
      })

      // Act
      const resposta = await operador().get('/operador/pedidos')

      // Assert
      const corpo = resposta.body as PedidosDoOperador
      expect(corpo.pedidos.map(({ id }) => id)).toEqual([novo.id, antigo.id])
      expect(corpo.pedidos[0]).toEqual({
        id: novo.id,
        situacao: 'recebido',
        veiculo: 'carro',
        valorEmCentavos: novo.valorEmCentavos,
        recebidoEm: novo.historico[0].em,
        situacaoDesde: novo.historico[0].em,
      })
      expect(JSON.stringify(corpo)).not.toMatch(/Rua Exemplo|Av\. Exemplo|90000-000|60110/)
    })

    it('CA-10 · as métricas contam em andamento, entregues, com falha e avisos esgotados', async () => {
      // Arrange
      const pedidos = await Promise.all([1, 2, 3, 4].map(() => pedir(ambiente.app)))
      const finais = { 1: 'entregue', 2: 'sem-entregador', 3: 'cancelado' } as const
      for (const [indice, final] of Object.entries(finais)) {
        await ambiente.prisma.pedido.update({
          where: { id: pedidos[Number(indice)].id },
          data: { situacao: final, finalizadoEm: new Date() },
        })
      }
      await ambiente.prisma.eventoDoWebhook.create({
        data: { pedidoId: pedidos[0].id, situacao: 'recebido', em: new Date(), envio: 'esgotado' },
      })

      // Act
      const resposta = await operador().get('/operador/pedidos')

      // Assert
      expect((resposta.body as PedidosDoOperador).metricas).toEqual({
        emAndamento: 1,
        entregues: 1,
        comFalha: 2,
        avisosEsgotados: 1,
      })
    })

    it('CA-11 · com mais de 50 pedidos, traz 50 e diz que há mais; a página seguinte traz o resto', async () => {
      // Arrange
      const base = await pedir(ambiente.app)
      const cotacao = await ambiente.prisma.pedido.findUniqueOrThrow({ where: { id: base.id } })
      await ambiente.prisma.pedido.createMany({
        data: Array.from({ length: 51 }, (_, i) => ({
          id: `ENT-T${String(i).padStart(3, '0')}`,
          referencia: `ref-${i}`,
          cotacaoId: cotacao.cotacaoId,
          volumes: 1,
          pesoEmKg: 1,
          volumeEmM3: 0.1,
          situacao: 'recebido',
          situacaoDesde: new Date(),
          recebidoEm: new Date(Date.now() - (i + 1) * MINUTO),
        })),
      })
      const total = await ambiente.prisma.pedido.count()

      // Act
      const [primeira, segunda] = [
        await operador().get('/operador/pedidos'),
        await operador().get('/operador/pedidos?pular=50'),
      ]

      // Assert
      expect((primeira.body as PedidosDoOperador).pedidos).toHaveLength(50)
      expect((primeira.body as PedidosDoOperador).temMais).toBe(true)
      expect((segunda.body as PedidosDoOperador).pedidos).toHaveLength(total - 50)
      expect((segunda.body as PedidosDoOperador).temMais).toBe(false)
    })

    it('CA-12 · sem pedidos, a lista vem vazia e as métricas com 0', async () => {
      // Act
      const resposta = await operador().get('/operador/pedidos')

      // Assert
      expect(resposta.body).toEqual({
        metricas: { emAndamento: 0, entregues: 0, comFalha: 0, avisosEsgotados: 0 },
        pedidos: [],
        temMais: false,
      })
    })
  })

  describe('pedido', () => {
    it('CA-13 · o detalhe traz os pontos com endereço, CEP e contato, os itens e o histórico', async () => {
      // Arrange
      const pedido = await pedir(ambiente.app)

      // Act
      const resposta = await operador().get(`/operador/pedidos/${pedido.id}`)

      // Assert
      expect(resposta.status).toBe(200)
      expect(resposta.body).toMatchObject({
        id: pedido.id,
        situacao: 'recebido',
        veiculo: 'carro',
        distanciaEmKm: pedido.distanciaEmKm,
        valorEmCentavos: pedido.valorEmCentavos,
        itens: { volumes: 8, pesoEmKg: 104, volumeEmM3: 0.12 },
        coleta: {
          endereco: 'Rua Exemplo das Flores, 120',
          cep: '60110000',
          contato: '(85) 90000-0001',
        },
        entrega: { endereco: 'Av. Exemplo, 455', cep: '60115150', contato: '(85) 90000-0002' },
        historico: [{ situacao: 'recebido', em: pedido.historico[0].em }],
      })
    })

    it('CA-14 · depois da limpeza de 30 dias, os pontos vêm vazios', async () => {
      // Arrange
      const pedido = await pedir(ambiente.app)
      await ambiente.prisma.pedido.update({
        where: { id: pedido.id },
        data: {
          enderecoDeColeta: null,
          contatoDeColeta: null,
          enderecoDeEntrega: null,
          contatoDeEntrega: null,
        },
      })

      // Act
      const corpo = await detalhe(pedido.id)

      // Assert
      expect(corpo.coleta).toBeNull()
      expect(corpo.entrega).toBeNull()
    })

    it('CA-15 · um código que não existe responde 404 com "Pedido não encontrado."', async () => {
      // Act
      const resposta = await operador().get('/operador/pedidos/ENT-ZZZZ')

      // Assert
      expect(resposta.status).toBe(404)
      expect(resposta.body).toMatchObject({ mensagem: 'Pedido não encontrado.' })
    })
  })

  describe('controles', () => {
    let pedido: RespostaDoPedidoDeEntrega

    beforeEach(async () => {
      pedido = await pedir(ambiente.app)
    })

    it('CA-16 · avançar leva do recebido ao entregue, com o histórico e um aviso por mudança', async () => {
      // Act
      for (let i = 0; i < 4; i++) await operador().post(`/operador/pedidos/${pedido.id}/avanco`)

      // Assert
      const corpo = await detalhe(pedido.id)
      expect(corpo.historico.map(({ situacao }) => situacao)).toEqual([
        'recebido',
        'entregador-designado',
        'coletado',
        'a-caminho-da-entrega',
        'entregue',
      ])
      expect(corpo.avisos.map(({ situacao }) => situacao)).toEqual([
        'entregador-designado',
        'coletado',
        'a-caminho-da-entrega',
        'entregue',
      ])
    })

    it('CA-16 · avançar também vale com o modo manual ligado', async () => {
      // Arrange
      await ambiente.prisma.configuracao.update({ where: { id: 1 }, data: { modoManual: true } })

      // Act
      const resposta = await operador().post(`/operador/pedidos/${pedido.id}/avanco`)

      // Assert
      expect(resposta.status).toBe(200)
      expect((resposta.body as DetalheDoPedidoDoOperador).situacao).toBe('entregador-designado')
    })

    it('CA-1 (SPEC-028) · avançar até entregador-designado grava a previsão da coleta', async () => {
      // Act
      await operador().post(`/operador/pedidos/${pedido.id}/avanco`)

      // Assert
      const resposta = await chamar(ambiente.app).get(`/pedidos/${pedido.id}`)
      const corpo = resposta.body as RespostaDoPedidoDeEntrega
      const designado = Date.parse(corpo.historico[1].em)
      expect(Date.parse(corpo.coletaPrevistaEm ?? '')).toBe(designado + 10 * MINUTO)
    })

    it('CA-17 · simular sem entregador leva o recebido a sem-entregador, com o aviso', async () => {
      // Act
      const resposta = await operador().post(`/operador/pedidos/${pedido.id}/sem-entregador`)

      // Assert
      const corpo = resposta.body as DetalheDoPedidoDoOperador
      expect(corpo.situacao).toBe('sem-entregador')
      expect(corpo.avisos.map(({ situacao }) => situacao)).toEqual(['sem-entregador'])
    })

    it('CA-18 · simular cancelamento leva o entregador-designado a cancelado pelo entregador', async () => {
      // Arrange
      await operador().post(`/operador/pedidos/${pedido.id}/avanco`)

      // Act
      const resposta = await operador().post(`/operador/pedidos/${pedido.id}/cancelamento`)

      // Assert
      expect(resposta.body).toMatchObject({
        situacao: 'cancelado',
        motivoDoCancelamento: 'entregador',
      })
    })

    it.each([
      ['simular sem entregador depois do recebido', 'sem-entregador', 1],
      ['simular cancelamento no recebido', 'cancelamento', 0],
      ['avançar um pedido entregue', 'avanco', 4],
    ])('CA-20 · %s responde 409 e nada muda', async (_caso, controle, avancos) => {
      // Arrange
      for (let i = 0; i < avancos; i++)
        await operador().post(`/operador/pedidos/${pedido.id}/avanco`)
      const antes = await detalhe(pedido.id)

      // Act
      const resposta = await operador().post(`/operador/pedidos/${pedido.id}/${controle}`)

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({
        mensagem: 'A situação do pedido mudou. Atualize a página.',
      })
      expect(await detalhe(pedido.id)).toEqual(antes)
    })

    it('o controle de um pedido que não existe responde 404', async () => {
      // Act
      const resposta = await operador().post('/operador/pedidos/ENT-ZZZZ/avanco')

      // Assert
      expect(resposta.status).toBe(404)
    })
  })

  describe('avisos', () => {
    let pedido: RespostaDoPedidoDeEntrega

    beforeEach(async () => {
      pedido = await pedir(ambiente.app)
      await chamar(ambiente.app).post(`/pedidos/${pedido.id}/cancelamento`)
    })

    async function aviso() {
      return ambiente.prisma.eventoDoWebhook.findFirstOrThrow({ where: { pedidoId: pedido.id } })
    }

    async function esgotar(): Promise<Date> {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 500 }))
      const { em } = await aviso()
      await ambiente.app.get(WebhooksService).rodada(em)
      const esgotadoEm = new Date(em.getTime() + 24 * 60 * MINUTO)
      await ambiente.prisma.eventoDoWebhook.updateMany({
        where: { pedidoId: pedido.id },
        data: { proximaEm: esgotadoEm },
      })
      await ambiente.app.get(WebhooksService).rodada(esgotadoEm)
      return esgotadoEm
    }

    it('CA-21 · o detalhe traz cada aviso com o estado, a próxima tentativa e as tentativas', async () => {
      // Arrange
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'))
      const { em } = await aviso()
      await ambiente.app.get(WebhooksService).rodada(em)

      // Act
      const corpo = await detalhe(pedido.id)

      // Assert
      expect(corpo.avisos).toEqual([
        {
          id: (await aviso()).id,
          situacao: 'cancelado',
          em: em.toISOString(),
          envio: 'pendente',
          proximaEm: new Date(em.getTime() + MINUTO).toISOString(),
          tentativas: [{ numero: 1, em: em.toISOString(), status: null }],
        },
      ])
    })

    it('CA-22 · reenviar o aviso esgotado volta a pendente na hora, com o mesmo id e as tentativas antigas', async () => {
      // Arrange
      await esgotar()
      const { id } = await aviso()

      // Act
      const resposta = await operador().post(`/operador/avisos/${id}/reenvio`)

      // Assert
      expect(resposta.status).toBe(200)
      const [reenviado] = (resposta.body as DetalheDoPedidoDoOperador).avisos
      expect(reenviado).toMatchObject({ id, envio: 'pendente' })
      expect(reenviado.tentativas).toHaveLength(1)
      expect(Date.parse(reenviado.proximaEm ?? '')).toBeLessThanOrEqual(Date.now())
    })

    it('CA-22 · depois do reenvio, as 24 horas contam a partir dele', async () => {
      // Arrange
      await esgotar()
      const { id } = await aviso()
      await operador().post(`/operador/avisos/${id}/reenvio`)
      const fetch = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(null, { status: 200 }))
      fetch.mockClear()

      // Act
      await ambiente.app.get(WebhooksService).rodada(new Date())

      // Assert
      expect(fetch).toHaveBeenCalledOnce()
      expect((await aviso()).envio).toBe('entregue')
    })

    it('CA-22 · depois do reenvio, as novas tentativas recomeçam do primeiro intervalo', async () => {
      // Arrange
      await esgotar()
      const { id } = await aviso()
      await ambiente.prisma.tentativaDoWebhook.createMany({
        data: [2, 3, 4, 5, 6, 7, 8].map((numero) => ({
          eventoId: id,
          numero,
          em: new Date(Date.now() - (9 - numero) * 60 * MINUTO),
          status: 500,
        })),
      })
      await operador().post(`/operador/avisos/${id}/reenvio`)
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 500 }))
      const agora = new Date()

      // Act
      await ambiente.app.get(WebhooksService).rodada(agora)

      // Assert
      expect((await aviso()).proximaEm).toEqual(new Date(agora.getTime() + MINUTO))
    })

    it('CA-23 · reenviar um aviso que não está esgotado responde 409', async () => {
      // Arrange
      const { id } = await aviso()

      // Act
      const resposta = await operador().post(`/operador/avisos/${id}/reenvio`)

      // Assert
      expect(resposta.status).toBe(409)
      expect(resposta.body).toMatchObject({ mensagem: 'Só o aviso esgotado pode ser reenviado.' })
    })

    it('reenviar um aviso que não existe responde 404', async () => {
      // Act
      const resposta = await operador().post(
        '/operador/avisos/00000000-0000-4000-8000-000000000000/reenvio',
      )

      // Assert
      expect(resposta.status).toBe(404)
      expect(resposta.body).toMatchObject({ mensagem: 'Aviso não encontrado.' })
    })
  })

  describe('registro', () => {
    it('CA-24 · registra a entrada, a recusa, os controles, o reenvio e a saída, sem usuário nem senha', async () => {
      // Arrange
      const pedido = await pedir(ambiente.app)
      await http().post('/operador/sessao').send({ usuario: 'operador', senha: 'errada-123' })
      await operador().post(`/operador/pedidos/${pedido.id}/avanco`)
      await operador().post(`/operador/pedidos/${pedido.id}/cancelamento`)
      const outro = await pedir(ambiente.app)
      await operador().post(`/operador/pedidos/${outro.id}/sem-entregador`)
      const { id } = await ambiente.prisma.eventoDoWebhook.findFirstOrThrow({
        where: { pedidoId: outro.id },
      })
      await ambiente.prisma.eventoDoWebhook.update({ where: { id }, data: { envio: 'esgotado' } })
      await operador().post(`/operador/avisos/${id}/reenvio`)
      await entrar(ambiente.app)

      // Act
      await http().delete('/operador/sessao').set('Cookie', cookie)

      // Assert
      expect(acoes()).toEqual(
        expect.arrayContaining([
          'operador.recusado',
          'operador.avancou',
          'operador.cancelou',
          'operador.sem-entregador',
          'operador.reenviou',
          'operador.entrou',
          'operador.saiu',
        ]),
      )
      const doPedido = ambiente.logs
        .map((linha) => JSON.parse(linha) as { acao?: string; pedidoId?: string })
        .filter(
          (linha) =>
            linha.acao && /^operador\.(avancou|cancelou|sem-entregador|reenviou)$/.test(linha.acao),
        )
        .map(({ acao, pedidoId }) => [acao, pedidoId])
      expect(doPedido).toEqual(
        expect.arrayContaining([
          ['operador.avancou', pedido.id],
          ['operador.cancelou', pedido.id],
          ['operador.sem-entregador', outro.id],
          ['operador.reenviou', outro.id],
        ]),
      )
      const linhas = ambiente.logs.join('\n')
      expect(linhas).not.toContain(SENHA_DO_OPERADOR)
      expect(linhas).not.toContain('errada-123')
      expect(linhas).not.toMatch(/"usuario"|operador=|Rua Exemplo|90000-000/)
    })
  })
})
