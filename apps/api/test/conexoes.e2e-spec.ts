import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { ThrottlerStorage } from '@nestjs/throttler'
import { hojeEmFortaleza } from '@elos/contratos'
import { argon2id, hash } from 'argon2'
import request from 'supertest'
import type { App } from 'supertest/types.js'

import { AppModule } from '../src/app.module.js'
import { EmailFalso } from '../src/compartilhado/email/email-falso.js'
import { EnvioDeEmail } from '../src/compartilhado/email/envio-de-email.js'
import { PrismaService } from '../src/compartilhado/prisma/prisma.service.js'
import { ConexoesService, dataEHora } from '../src/modulos/conexoes/conexoes.service.js'
import { RodadaDaConexao } from '../src/modulos/conexoes/rodada-da-conexao.js'

// Precisa do PostgreSQL no ar (pnpm banco). Contas fictícias, apagadas antes de cada teste e no fim
// (SPEC-010). A rodada olha o banco inteiro: os arquivos e2e rodam um de cada vez
const DOMINIO = '@conexoes-e2e.elos.test'
const SENHA = 'senha-bem-longa'
const UMA_HORA = 60 * 60 * 1000
const UM_DIA = 24 * UMA_HORA
const CEP_DO_DOADOR = '60110-200'

const limiteDesligado = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }),
}

type Frente = 'alimentacao' | 'saude' | 'assistencia_social'

let app: INestApplication<App>
let prisma: PrismaService
let conexoes: ConexoesService
let senhaHash: string
let numero = 0
const email = new EmailFalso()

// O dia em Fortaleza, deslocado de hoje: a validade é comparada com o dia de lá
function dia(deslocamento: number): string {
  return hojeEmFortaleza(new Date(Date.now() + deslocamento * UM_DIA))
}

// Fictício e fora da faixa dos outros e2e, para o índice único
function cnpj(): string {
  numero += 1
  return `82${String(numero).padStart(6, '0')}000100`
}

async function doador(cep: string | null = CEP_DO_DOADOR): Promise<string> {
  const conta = await prisma.conta.create({
    data: {
      email: `doador${numero + 1}${DOMINIO}`,
      senhaHash,
      perfil: 'empresa',
      situacao: 'aprovada',
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
      doador: {
        create: {
          cnpj: cnpj(),
          razaoSocial: 'PADARIA EXEMPLO LTDA',
          responsavel: 'Maria Exemplo',
          endereco: 'RUA EXEMPLO, 100 · CENTRO · FORTALEZA/CE',
          cep,
          consulta: 'feita',
        },
      },
    },
    select: { doador: { select: { id: true } } },
  })
  return conta.doador?.id ?? ''
}

async function instituicao(
  dados: { cep?: string | null; frente?: Frente; situacao?: 'aprovada' | 'pendente' } = {},
): Promise<{ id: string; contaId: string; email: string }> {
  const endereco = `instituicao${numero + 1}${DOMINIO}`
  const conta = await prisma.conta.create({
    data: {
      email: endereco,
      senhaHash,
      perfil: 'instituicao',
      situacao: dados.situacao ?? 'aprovada',
      emailConfirmadoEm: new Date(),
      termosAceitosEm: new Date(),
      versaoDosTermos: 'rascunho',
      instituicao: {
        create: {
          cnpj: cnpj(),
          razaoSocial: 'ASSOCIACAO EXEMPLO',
          responsavel: 'Joana Exemplo',
          endereco: 'RUA EXEMPLO, 200 · CENTRO · FORTALEZA/CE',
          cep: dados.cep === undefined ? '60110-100' : dados.cep,
          frente: dados.frente ?? 'alimentacao',
          consulta: 'feita',
        },
      },
    },
    select: { id: true, instituicao: { select: { id: true } } },
  })
  return { id: conta.instituicao?.id ?? '', contaId: conta.id, email: endereco }
}

async function oferta(
  doadorId: string,
  dados: { validade?: string; categoria?: 'alimentos' | 'higiene' } = {},
): Promise<string> {
  const { id } = await prisma.oferta.create({
    data: {
      doadorId,
      produto: 'Pão francês',
      categoria: dados.categoria ?? 'alimentos',
      validade: new Date(`${dados.validade ?? dia(1)}T00:00:00Z`),
      condicoes: 'Retirar até as 18h',
      modo: 'moto',
      itens: {
        create: {
          quantidade: 10,
          pesoDaUnidade: 0.5,
          comprimento: 10,
          largura: 10,
          altura: 10,
          fragil: false,
          refrigerado: false,
        },
      },
    },
    select: { id: true },
  })
  return id
}

async function necessidade(
  instituicaoId: string,
  dados: { prioridade?: 'alta' | 'media' | 'baixa'; criadaEm?: Date } = {},
): Promise<string> {
  const { id } = await prisma.necessidade.create({
    data: {
      instituicaoId,
      descricao: 'Pão',
      categoria: 'alimentos',
      quantidade: 60,
      unidade: 'unidades',
      prioridade: dados.prioridade ?? 'alta',
      ...(dados.criadaEm && { criadaEm: dados.criadaEm }),
    },
    select: { id: true },
  })
  return id
}

function propostasDa(ofertaId: string) {
  return prisma.proposta.findMany({ where: { ofertaId }, orderBy: { criadaEm: 'asc' } })
}

beforeAll(async () => {
  senhaHash = await hash(SENHA, { type: argon2id })
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ThrottlerStorage)
    .useValue(limiteDesligado)
    .overrideProvider(EnvioDeEmail)
    .useValue(email)
    // Sem o agendador: a rodada de verdade, no meio de um teste, mudaria o que ele confere
    .overrideProvider(RodadaDaConexao)
    .useValue({})
    .compile()
  app = modulo.createNestApplication<INestApplication<App>>()
  await app.init()
  prisma = app.get(PrismaService)
  conexoes = app.get(ConexoesService)
})

beforeEach(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  email.limpar()
})

afterAll(async () => {
  await prisma.conta.deleteMany({ where: { email: { endsWith: DOMINIO } } })
  await app.close()
})

describe('Propor (e2e)', () => {
  it('CA-1 · a rodada cria a proposta pendente e põe a oferta e a necessidade em andamento', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    const necessidadeId = await necessidade((await instituicao()).id)

    // Act
    await conexoes.rodada(agora)

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta).toMatchObject({ necessidadeId, situacao: 'pendente' })
    expect(proposta?.prazo.getTime()).toBe(agora.getTime() + 2 * UMA_HORA)
    expect(await prisma.oferta.findUnique({ where: { id: ofertaId } })).toMatchObject({
      situacao: 'em_proposta',
    })
    expect(await prisma.necessidade.findUnique({ where: { id: necessidadeId } })).toMatchObject({
      situacao: 'em_andamento',
    })
  })

  it('CA-1 · a proposta vai para a necessidade de maior pontuação', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id, { prioridade: 'baixa' })
    const alta = await necessidade((await instituicao()).id, { prioridade: 'alta' })

    // Act
    await conexoes.propor(ofertaId, new Date())

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta?.necessidadeId).toBe(alta)
  })

  it.each([
    ['de instituição com a conta pendente', { situacao: 'pendente' as const }],
    ['de instituição cuja frente não aceita a categoria', { frente: 'saude' as const }],
    ['de instituição com o CEP longe do doador', { cep: '01310-100' }],
  ])('CA-2 · a necessidade %s não concorre', async (_caso, dados) => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao(dados)).id)

    // Act
    const proposta = await conexoes.propor(ofertaId, new Date())

    // Assert
    expect(proposta).toBeNull()
  })

  it('CA-2 · a necessidade com a data-limite vencida não concorre', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    const necessidadeId = await necessidade((await instituicao()).id)
    await prisma.necessidade.update({
      where: { id: necessidadeId },
      data: { dataLimite: new Date(`${dia(-1)}T00:00:00Z`) },
    })

    // Act
    const proposta = await conexoes.propor(ofertaId, new Date())

    // Assert
    expect(proposta).toBeNull()
  })

  it('CA-2 · a necessidade de outra categoria não concorre', async () => {
    // Arrange
    const ofertaId = await oferta(await doador(), { categoria: 'higiene' })
    await necessidade((await instituicao({ frente: 'assistencia_social' })).id)

    // Act
    const proposta = await conexoes.propor(ofertaId, new Date())

    // Assert
    expect(proposta).toBeNull()
  })

  it('CA-2 · sem o CEP da instituição, a necessidade concorre com a proximidade 0', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao({ cep: null })).id)

    // Act
    await conexoes.propor(ofertaId, new Date())

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta?.proximidade).toBe(0)
  })

  it('CA-3 · sem necessidade compatível, a oferta continua disponível', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())

    // Act
    await conexoes.rodada(new Date())

    // Assert
    expect(await prisma.oferta.findUnique({ where: { id: ofertaId } })).toMatchObject({
      situacao: 'disponivel',
    })
    expect(await propostasDa(ofertaId)).toHaveLength(0)
  })

  it('CA-3 · a oferta sem proposta concorre de novo quando surge uma necessidade compatível', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await conexoes.rodada(new Date())
    const necessidadeId = await necessidade((await instituicao()).id)

    // Act
    await conexoes.rodada(new Date())

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta?.necessidadeId).toBe(necessidadeId)
  })

  it('CA-6 · no empate, a proposta vai para a necessidade registrada primeiro', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id, { criadaEm: new Date(Date.now() - UMA_HORA) })
    const antiga = await necessidade((await instituicao()).id, {
      criadaEm: new Date(Date.now() - 2 * UMA_HORA),
    })

    // Act
    await conexoes.propor(ofertaId, new Date())

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta?.necessidadeId).toBe(antiga)
  })

  it('CA-7 · a proposta guarda a pontuação, os componentes e os pesos, sem dados das partes', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)

    // Act
    await conexoes.propor(ofertaId, new Date())

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta).toMatchObject({
      pontuacao: expect.any(Number),
      prioridade: expect.any(Number),
      urgencia: expect.any(Number),
      proximidade: expect.any(Number),
      equidade: expect.any(Number),
      pesos: { prioridade: 30, urgencia: 25, proximidade: 20, equidade: 25 },
    })
    expect(Object.keys(proposta ?? {}).sort()).toEqual(
      [
        'aceitasEm30Dias',
        // Retirada (SPEC-012): o código e os erros, sem dado das partes
        'codigoDeRetirada',
        'errosDeRetirada',
        'errosDeRetiradaDesde',
        'retiradaEm',
        // Entrega (SPEC-019): a forma, o código do provedor, o valor e a situação, sem dado das partes
        'chegada',
        'codigoDaEntrega',
        'valorDaEntregaEmCentavos',
        'situacaoDaEntrega',
        'entregueEm',
        // Novas tentativas (SPEC-025). O telefone é só o de quem recebe, vazio até a entrega ser
        // pedida e apagado no fim dela (CA-17)
        'referenciaDaEntrega',
        'referenciaEmEnvio',
        'valorConfirmadoEmCentavos',
        'novaCotacaoEmCentavos',
        'proximaTentativaEm',
        'telefoneDaEntrega',
        // Fim da entrega que falha (SPEC-026): quantidade, prazos e motivo, sem dado das partes
        'quantidadeAceita',
        'falhouEm',
        'esperaAte',
        'avisoDoValorEm',
        'devolvidaEm',
        'motivoDaDevolucao',
        // Previsão da coleta (SPEC-028): só uma hora, sem dado das partes
        'coletaPrevistaEm',
        'criadaEm',
        'diasSemDoacao',
        'equidade',
        'expiradaEm',
        'id',
        'lembreteEnviadoEm',
        'necessidadeId',
        'ofertaId',
        'pesos',
        'pontuacao',
        'prazo',
        'prioridade',
        'proximidade',
        'respondidaEm',
        'situacao',
        'urgencia',
      ].sort(),
    )
  })

  it('CA-8 · a oferta com a validade além de 3 dias tem 24 horas para a resposta', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador(), { validade: dia(5) })
    await necessidade((await instituicao()).id)

    // Act
    await conexoes.propor(ofertaId, agora)

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta?.prazo.getTime()).toBe(agora.getTime() + UM_DIA)
  })

  it('CA-9 · a oferta em proposta não recebe outra proposta', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)
    await necessidade((await instituicao()).id)
    await conexoes.rodada(new Date())

    // Act
    await conexoes.rodada(new Date())

    // Assert
    expect(await propostasDa(ofertaId)).toHaveLength(1)
  })

  it('CA-9 · a necessidade em andamento não recebe outra proposta', async () => {
    // Arrange
    const id = await doador()
    const primeira = await oferta(id)
    const segunda = await oferta(id)
    await necessidade((await instituicao()).id)

    // Act
    await conexoes.rodada(new Date())

    // Assert
    expect(await propostasDa(primeira)).toHaveLength(1)
    expect(await prisma.oferta.findUnique({ where: { id: segunda } })).toMatchObject({
      situacao: 'disponivel',
    })
  })
})

describe('Avisar (e2e)', () => {
  it('CA-10 · envia o e-mail da proposta à instituição, sem dados do doador', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    const escolhida = await instituicao()
    await necessidade(escolhida.id)

    // Act
    const propostaId = await conexoes.propor(ofertaId, agora)

    // Assert
    const [mensagem] = email.enviados
    const prazo = dataEHora(new Date(agora.getTime() + 2 * UMA_HORA))
    expect(mensagem).toMatchObject({
      para: escolhida.email,
      assunto: 'Nova proposta de doação no Elos',
    })
    expect(mensagem?.texto).toContain('Categoria: Alimentos')
    expect(mensagem?.texto).toContain('Produto: Pão francês')
    expect(mensagem?.texto).toContain('Itens: 1')
    expect(mensagem?.texto).toContain(`Responda até ${prazo}.`)
    expect(mensagem?.texto).toContain(`http://localhost:5173/instituicao/propostas/${propostaId}`)
    expect(mensagem?.texto).not.toMatch(/PADARIA|RUA EXEMPLO|60110|82\d{12}|Maria/)
  })

  it('CA-12 · quando resta um quarto do prazo, envia um lembrete, uma vez só', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    const escolhida = await instituicao()
    await necessidade(escolhida.id)
    await conexoes.propor(ofertaId, agora)
    email.limpar()
    const restaUmQuarto = new Date(agora.getTime() + 1.5 * UMA_HORA)
    await conexoes.rodada(restaUmQuarto)

    // Act
    await conexoes.rodada(new Date(restaUmQuarto.getTime() + 60 * 1000))

    // Assert
    expect(email.enviados).toHaveLength(1)
    expect(email.enviados[0]).toMatchObject({
      para: escolhida.email,
      assunto: 'Lembrete: proposta de doação aguardando resposta',
    })
    expect(email.enviados[0]?.texto).toContain(
      `Responda até ${dataEHora(new Date(agora.getTime() + 2 * UMA_HORA))}.`,
    )
  })

  it('CA-12 · antes de restar um quarto do prazo, não envia o lembrete', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)
    await conexoes.propor(ofertaId, agora)
    email.limpar()

    // Act
    await conexoes.rodada(new Date(agora.getTime() + UMA_HORA))

    // Assert
    expect(email.enviados).toHaveLength(0)
  })

  it('CA-12 · a proposta já respondida não recebe o lembrete', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)
    const propostaId = await conexoes.propor(ofertaId, agora)
    await prisma.proposta.update({
      where: { id: propostaId ?? '' },
      data: { situacao: 'aceita', respondidaEm: agora },
    })
    email.limpar()

    // Act
    await conexoes.rodada(new Date(agora.getTime() + 1.75 * UMA_HORA))

    // Assert
    expect(email.enviados).toHaveLength(0)
  })
})

describe('Prazo vencido (e2e)', () => {
  it('CA-13 · a proposta vencida expira e a oferta vai para a próxima instituição na mesma rodada', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    const primeira = await necessidade((await instituicao()).id, { prioridade: 'alta' })
    const segunda = await necessidade((await instituicao()).id, { prioridade: 'baixa' })
    await conexoes.propor(ofertaId, agora)

    // Act
    await conexoes.rodada(new Date(agora.getTime() + 2 * UMA_HORA + 1000))

    // Assert
    const [vencida, nova] = await propostasDa(ofertaId)
    expect(vencida).toMatchObject({ necessidadeId: primeira, situacao: 'expirada' })
    expect(vencida?.expiradaEm).toBeInstanceOf(Date)
    expect(nova).toMatchObject({ necessidadeId: segunda, situacao: 'pendente' })
    expect(await prisma.necessidade.findUnique({ where: { id: primeira } })).toMatchObject({
      situacao: 'aberta',
    })
  })

  it('CA-13 · sem outra instituição, a oferta volta a disponível', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)
    await conexoes.propor(ofertaId, agora)

    // Act
    await conexoes.rodada(new Date(agora.getTime() + 2 * UMA_HORA + 1000))

    // Assert
    expect(await prisma.oferta.findUnique({ where: { id: ofertaId } })).toMatchObject({
      situacao: 'disponivel',
    })
  })

  it('CA-14 · deixar a proposta vencer não muda a equidade da instituição', async () => {
    // Arrange
    const agora = new Date()
    const id = await doador()
    const primeira = await oferta(id)
    const escolhida = await instituicao()
    await necessidade(escolhida.id)
    await conexoes.propor(primeira, agora)
    const depois = new Date(agora.getTime() + 2 * UMA_HORA + 1000)
    await conexoes.expirarPropostas(depois)
    const segunda = await oferta(id)

    // Act
    await conexoes.propor(segunda, depois)

    // Assert
    const [proposta] = await propostasDa(segunda)
    expect(proposta).toMatchObject({ equidade: 100, diasSemDoacao: null, aceitasEm30Dias: 0 })
  })

  it('CA-5 · a doação aceita há 15 dias conta na equidade', async () => {
    // Arrange
    const agora = new Date()
    const id = await doador()
    const primeira = await oferta(id)
    const escolhida = await instituicao()
    await necessidade(escolhida.id)
    const aceita = await conexoes.propor(primeira, agora)
    await prisma.proposta.update({
      where: { id: aceita ?? '' },
      data: { situacao: 'aceita', respondidaEm: new Date(agora.getTime() - 15 * UM_DIA) },
    })
    await necessidade(escolhida.id)
    const segunda = await oferta(id)

    // Act
    await conexoes.propor(segunda, agora)

    // Assert
    const [proposta] = await propostasDa(segunda)
    expect(proposta).toMatchObject({ equidade: 65, diasSemDoacao: 15, aceitasEm30Dias: 1 })
  })

  it('CA-15 · a oferta que passa da validade durante a proposta expira, e a necessidade volta a aberta', async () => {
    // Arrange
    const agora = new Date()
    const ofertaId = await oferta(await doador(), { validade: dia(0) })
    const necessidadeId = await necessidade((await instituicao()).id)
    await conexoes.propor(ofertaId, agora)

    // Act
    await conexoes.rodada(new Date(agora.getTime() + UM_DIA))

    // Assert
    const [proposta] = await propostasDa(ofertaId)
    expect(proposta?.situacao).toBe('expirada')
    expect(await prisma.oferta.findUnique({ where: { id: ofertaId } })).toMatchObject({
      situacao: 'expirada',
    })
    expect(await prisma.necessidade.findUnique({ where: { id: necessidadeId } })).toMatchObject({
      situacao: 'aberta',
    })
  })
})

describe('Doador (e2e)', () => {
  async function sessaoDoDoador(): Promise<string> {
    const conta = await prisma.conta.findFirstOrThrow({
      where: { email: { startsWith: 'doador', endsWith: DOMINIO } },
      select: { email: true },
    })
    const resposta = await request(app.getHttpServer())
      .post('/auth/entrar')
      .send({ email: conta.email, senha: SENHA })
    const linhas = ([] as string[]).concat(resposta.headers['set-cookie'] ?? [])
    return (linhas.find((linha) => linha.startsWith('acesso=')) ?? '').split(';')[0] ?? ''
  }

  it('CA-16 · a lista do doador mostra a oferta em proposta como em-proposta', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)
    await conexoes.propor(ofertaId, new Date())
    const cookie = await sessaoDoDoador()

    // Act
    const resposta = await request(app.getHttpServer()).get('/ofertas').set('Cookie', cookie)

    // Assert
    expect(resposta.body).toEqual([
      expect.objectContaining({ id: ofertaId, situacao: 'em-proposta' }),
    ])
  })

  it('CA-16 · a oferta em proposta não é cancelada', async () => {
    // Arrange
    const ofertaId = await oferta(await doador())
    await necessidade((await instituicao()).id)
    await conexoes.propor(ofertaId, new Date())
    const cookie = await sessaoDoDoador()

    // Act
    const resposta = await request(app.getHttpServer())
      .post(`/ofertas/${ofertaId}/cancelamento`)
      .set('Cookie', cookie)

    // Assert
    expect(resposta.status).toBe(409)
    expect(resposta.body).toMatchObject({
      mensagem: 'Só ofertas aguardando conexão podem ser canceladas.',
    })
  })
})
