import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import {
  ALFABETO_DO_CODIGO,
  MENSAGEM_DE_CHEGADA_ESCOLHIDA,
  MENSAGEM_DE_COTACAO_INDISPONIVEL,
  MENSAGEM_DE_COTACAO_VENCIDA_NA_PROPOSTA,
  MENSAGEM_DE_PROPOSTA_NAO_ACEITA,
  MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA,
  MENSAGEM_DE_PROPOSTA_RESPONDIDA,
  MENSAGEM_DE_SO_RETIRADA,
  MENSAGEM_DE_TROCA_INDISPONIVEL,
  MENSAGEM_DE_VALOR_MUDADO,
  MENSAGEM_SEM_DECISAO_A_TOMAR,
  hojeEmFortaleza,
  mensagemDoAceite,
  telefoneValido,
  type CotacaoDaProposta,
  type EventoDaEntrega,
  type MotivoSemEntrega,
  type PedidoDeEntregaDaProposta,
  type PropostaDaInstituicao,
  type PropostaNaLista,
  type SituacaoDaEntrega,
} from '@elos/contratos'

import { randomInt } from 'node:crypto'

import {
  CotacaoVencida,
  EntregasIndisponivel,
  ServicoDeEntregas,
} from '../../compartilhado/entregas/servico-de-entregas.js'
import { FORMATO_DE_UUID, inicioDoDia } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { contar } from '../../compartilhado/metricas/metricas.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'
import type { Prisma } from '../../generated/prisma/client.js'
import { AvisosAoDoadorService } from './avisos-ao-doador.service.js'
import { DevolucaoService } from './devolucao.service.js'
import {
  INTERVALO_DA_TENTATIVA_MS,
  SELECAO_DA_CHEGADA,
  SITUACOES_DE_FALHA,
  montarPedido,
  falhou,
} from './entrega.js'
import { componentesExplicados, fraseDaProximidade } from './frases.js'
import { diasAte } from './pontuacao.js'

// 6 caracteres sorteados com gerador criptográfico: 31^6, cerca de 887 milhões (SPEC-012, CA-4)
export function sortearCodigo(): string {
  return Array.from(
    { length: 6 },
    () => ALFABETO_DO_CODIGO[randomInt(ALFABETO_DO_CODIGO.length)],
  ).join('')
}

// A proposta mudou entre a leitura e a gravação (prazo, rodada ou outra aba)
class JaRespondida extends Error {}

interface DadosDaChegada {
  modo: string
  telefoneParaColeta: string | null
  itens: { refrigerado: boolean }[]
  cepDoDoador: string | null
  cepDaInstituicao: string | null
}

// Por que a entrega não é oferecida (SPEC-019, CA-2 e CA-3): a oferta só de retirada (refrigerada
// ou acima do limite do carro, pela regra da SPEC-007), ou o CEP ou o telefone que faltam
export function motivoSemEntrega(dados: DadosDaChegada): MotivoSemEntrega | undefined {
  if (dados.modo === 'retirada') {
    return dados.itens.some((item) => item.refrigerado) ? 'refrigerado' : 'limite'
  }
  if (!dados.cepDoDoador || !dados.cepDaInstituicao) return 'dados'
  if (!telefoneValido(dados.telefoneParaColeta ?? undefined)) return 'dados'
  return undefined
}

// A instituição vê, aceita e recusa as próprias propostas (SPEC-011). Nada do doador sai daqui:
// nem nome, CNPJ, endereço, CEP, e-mail, condições nem id (ADR-008, CA-6)
@Injectable()
export class PropostasService {
  private readonly logger = new Logger(PropostasService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
    private readonly entregas: ServicoDeEntregas,
    private readonly devolucao: DevolucaoService,
    private readonly doador: AvisosAoDoadorService,
  ) {}

  async listar(sessao: Sessao): Promise<PropostaNaLista[]> {
    const propostas = await this.prisma.proposta.findMany({
      where: { necessidade: { instituicao: { contaId: sessao.contaId } } },
      orderBy: { criadaEm: 'desc' },
      select: {
        id: true,
        situacao: true,
        prazo: true,
        retiradaEm: true,
        entregueEm: true,
        novaCotacaoEmCentavos: true,
        motivoDaDevolucao: true,
        oferta: { select: { produto: true, categoria: true } },
      },
    })
    return propostas.map(
      ({
        oferta,
        prazo,
        retiradaEm,
        entregueEm,
        novaCotacaoEmCentavos,
        motivoDaDevolucao,
        ...proposta
      }) => ({
        ...proposta,
        produto: oferta.produto,
        categoria: oferta.categoria,
        prazo: prazo.toISOString(),
        ...(retiradaEm && { retiradaEm: retiradaEm.toISOString() }),
        ...(entregueEm && { entregueEm: entregueEm.toISOString() }),
        ...(proposta.situacao === 'aceita' && novaCotacaoEmCentavos && { aguardaValor: true }),
        ...(motivoDaDevolucao && { motivoDaDevolucao }),
      }),
    )
  }

  async buscar(id: string, sessao: Sessao, agora = new Date()): Promise<PropostaDaInstituicao> {
    const proposta = await this.prisma.proposta.findFirst({
      where: { ...this.daSessao(id, sessao) },
      select: {
        id: true,
        situacao: true,
        prazo: true,
        pontuacao: true,
        prioridade: true,
        urgencia: true,
        proximidade: true,
        equidade: true,
        diasSemDoacao: true,
        aceitasEm30Dias: true,
        codigoDeRetirada: true,
        retiradaEm: true,
        chegada: true,
        codigoDaEntrega: true,
        valorDaEntregaEmCentavos: true,
        situacaoDaEntrega: true,
        entregueEm: true,
        referenciaEmEnvio: true,
        valorConfirmadoEmCentavos: true,
        novaCotacaoEmCentavos: true,
        proximaTentativaEm: true,
        esperaAte: true,
        quantidadeAceita: true,
        motivoDaDevolucao: true,
        situacoesDaEntrega: { orderBy: { em: 'asc' }, select: { situacao: true, em: true } },
        oferta: {
          select: {
            produto: true,
            categoria: true,
            validade: true,
            modo: true,
            telefoneParaColeta: true,
            itens: { select: { refrigerado: true } },
            // Só o endereço, e só entre a escolha da retirada e ela (ADR-018, SPEC-012 CA-2 e CA-3);
            // o CEP só para saber se a entrega é possível (SPEC-019, CA-3)
            doador: { select: { endereco: true, cep: true } },
          },
        },
        necessidade: {
          select: {
            descricao: true,
            quantidade: true,
            atendido: true,
            unidade: true,
            prioridade: true,
            instituicao: { select: { cep: true } },
          },
        },
      },
    })
    if (!proposta) throw this.naoEncontrada()

    const { oferta, necessidade } = proposta
    const validade = oferta.validade.toISOString().slice(0, 10)
    return {
      id: proposta.id,
      produto: oferta.produto,
      categoria: oferta.categoria,
      situacao: proposta.situacao,
      prazo: proposta.prazo.toISOString(),
      ...(proposta.motivoDaDevolucao && { motivoDaDevolucao: proposta.motivoDaDevolucao }),
      ...(proposta.quantidadeAceita && { quantidadeAceita: proposta.quantidadeAceita }),
      itens: oferta.itens.length,
      validade,
      distancia: fraseDaProximidade(proposta.proximidade),
      necessidade: {
        descricao: necessidade.descricao,
        falta: Math.max(0, necessidade.quantidade - necessidade.atendido),
        unidade: necessidade.unidade,
      },
      pontuacao: proposta.pontuacao,
      componentes: componentesExplicados({
        prioridadeDaNecessidade: necessidade.prioridade,
        notas: {
          prioridade: proposta.prioridade,
          urgencia: proposta.urgencia,
          proximidade: proposta.proximidade,
          equidade: proposta.equidade,
        },
        diasAteAValidade: diasAte(hojeEmFortaleza(agora), validade),
        diasSemDoacao: proposta.diasSemDoacao,
        aceitasEm30Dias: proposta.aceitasEm30Dias,
      }),
      ...this.retirada(
        proposta.situacao,
        proposta.codigoDeRetirada,
        proposta.retiradaEm,
        oferta.doador.endereco,
      ),
      ...this.chegada(
        proposta,
        {
          modo: oferta.modo,
          telefoneParaColeta: oferta.telefoneParaColeta,
          itens: oferta.itens,
          cepDoDoador: oferta.doador.cep,
          cepDaInstituicao: necessidade.instituicao.cep,
        },
        validade < hojeEmFortaleza(agora),
      ),
    }
  }

  // A forma escolhida, o motivo de só haver a retirada e, na entrega, o código, a situação e o
  // valor (SPEC-019). Nada do endereço nem do telefone de ninguém
  private chegada(
    proposta: {
      situacao: string
      chegada: 'entrega' | 'retirada' | null
      codigoDaEntrega: string | null
      valorDaEntregaEmCentavos: number | null
      situacaoDaEntrega: string | null
      entregueEm: Date | null
      referenciaEmEnvio: string | null
      valorConfirmadoEmCentavos: number | null
      novaCotacaoEmCentavos: number | null
      proximaTentativaEm: Date | null
      esperaAte: Date | null
      situacoesDaEntrega: { situacao: string; em: Date }[]
    },
    dados: DadosDaChegada,
    validadeVencida: boolean,
  ): Pick<PropostaDaInstituicao, 'chegada' | 'semEntrega' | 'entrega' | 'entregueEm'> {
    if (proposta.situacao !== 'aceita') return {}
    const semEntrega = proposta.chegada === 'entrega' ? undefined : motivoSemEntrega(dados)
    return {
      ...(proposta.chegada && { chegada: proposta.chegada }),
      ...(semEntrega && { semEntrega }),
      ...(proposta.chegada === 'entrega' &&
        proposta.codigoDaEntrega &&
        proposta.valorDaEntregaEmCentavos && {
          entrega: {
            codigo: proposta.codigoDaEntrega,
            situacao: (proposta.situacaoDaEntrega ?? 'recebido') as SituacaoDaEntrega,
            valorEmCentavos: proposta.valorDaEntregaEmCentavos,
            ...(proposta.situacoesDaEntrega.length > 0 && {
              historico: proposta.situacoesDaEntrega.map(({ situacao, em }) => ({
                situacao: situacao as SituacaoDaEntrega,
                em: em.toISOString(),
              })),
            }),
            ...(falhou(proposta.situacaoDaEntrega) && {
              falha: {
                validadeVencida,
                podeTrocar: !validadeVencida && !proposta.referenciaEmEnvio,
                ...(!validadeVencida &&
                  proposta.esperaAte && { esperaAte: proposta.esperaAte.toISOString() }),
                ...(!validadeVencida &&
                  proposta.proximaTentativaEm && {
                    proximaTentativaEm: proposta.proximaTentativaEm.toISOString(),
                  }),
                ...(!validadeVencida &&
                  proposta.novaCotacaoEmCentavos && {
                    novaCotacao: {
                      valorEmCentavos: proposta.novaCotacaoEmCentavos,
                      confirmadoEmCentavos:
                        proposta.valorConfirmadoEmCentavos ?? proposta.valorDaEntregaEmCentavos,
                    },
                  }),
              },
            }),
          },
        }),
      ...(proposta.entregueEm && { entregueEm: proposta.entregueEm.toISOString() }),
    }
  }

  // Aceita e não retirada: endereço e código; retirada: só a data (SPEC-012, CA-1 a CA-3 e CA-10)
  private retirada(
    situacao: string,
    codigo: string | null,
    retiradaEm: Date | null,
    endereco: string,
  ): Pick<PropostaDaInstituicao, 'enderecoDeRetirada' | 'codigoDeRetirada' | 'retiradaEm'> {
    if (situacao !== 'aceita') return {}
    if (retiradaEm) return { retiradaEm: retiradaEm.toISOString() }
    if (!codigo) return {}
    return { enderecoDeRetirada: endereco, codigoDeRetirada: codigo }
  }

  // A proposta, a necessidade e a oferta mudam juntas, e só se a proposta ainda aguarda resposta
  // dentro do prazo (CA-7, CA-8, CA-14, CA-15)
  async aceitar(id: string, atendido: unknown, sessao: Sessao, agora = new Date()): Promise<void> {
    const proposta = await this.prisma.proposta.findFirst({
      where: this.daSessao(id, sessao),
      select: {
        situacao: true,
        prazo: true,
        ofertaId: true,
        oferta: { select: { modo: true } },
        necessidade: { select: { id: true, quantidade: true, atendido: true } },
      },
    })
    if (!proposta) throw this.naoEncontrada()
    if (proposta.situacao !== 'pendente' || proposta.prazo <= agora) throw this.respondida()
    // A oferta só de retirada já fica com a retirada escolhida; as outras esperam a escolha da
    // instituição entre entrega e retirada (SPEC-019, CA-1 e CA-2)
    const soRetirada = proposta.oferta.modo === 'retirada'

    const { necessidade } = proposta
    const falta = necessidade.quantidade - necessidade.atendido
    if (
      typeof atendido !== 'number' ||
      !Number.isInteger(atendido) ||
      atendido < 1 ||
      atendido > falta
    ) {
      throw paraQuemUsa(new BadRequestException(mensagemDoAceite(falta)))
    }
    const total = necessidade.atendido + atendido

    await this.responder(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: { id, situacao: 'pendente', prazo: { gt: agora } },
        data: {
          situacao: 'aceita',
          respondidaEm: agora,
          quantidadeAceita: atendido,
          ...(soRetirada && { chegada: 'retirada', codigoDeRetirada: sortearCodigo() }),
        },
      })
      if (count === 0) throw new JaRespondida()
      // Com o atendido lido: uma devolução ao mesmo tempo (SPEC-026) o muda, e o total seria outro
      const somada = await tx.necessidade.updateMany({
        where: { id: necessidade.id, situacao: 'em_andamento', atendido: necessidade.atendido },
        // Atendida por inteiro sai da disputa; com parte, volta a concorrer pelo que falta (CA-8)
        data: {
          atendido: total,
          situacao: total >= necessidade.quantidade ? 'atendida' : 'aberta',
        },
      })
      if (somada.count === 0) throw new JaRespondida()
      await tx.oferta.updateMany({
        where: { id: proposta.ofertaId, situacao: 'em_proposta' },
        data: { situacao: 'conectada' },
      })
    })
    contar('propostas_respondidas', { situacao: 'aceita' })
    this.registro.registrar({
      acao: 'proposta.aceita',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  // A cotação da entrega da proposta aceita, ainda sem forma escolhida (SPEC-019, CA-1 a CA-4)
  async cotacao(id: string, sessao: Sessao): Promise<CotacaoDaProposta> {
    const proposta = await this.paraEscolher(id, sessao)
    const motivo = motivoSemEntrega(this.dadosDaChegada(proposta))
    if (motivo) return { disponivel: false, motivo }
    const { oferta, necessidade } = proposta
    try {
      const cotacao = await this.entregas.cotar({
        veiculo: oferta.modo as 'moto' | 'carro',
        coleta: { cep: oferta.doador.cep ?? '' },
        entrega: { cep: necessidade.instituicao.cep ?? '' },
      })
      return {
        disponivel: true,
        cotacao: cotacao.id,
        veiculo: cotacao.veiculo,
        valorEmCentavos: cotacao.valorEmCentavos,
        prazoEmMinutos: cotacao.prazoEmMinutos,
      }
    } catch {
      throw this.cotacaoIndisponivel()
    }
  }

  // Pede a entrega ao serviço de entregas, com o endereço, o CEP e o telefone de cada ponta e mais
  // nada (ADR-018, SPEC-019 CA-6, CA-8 e CA-11). O id da proposta é a chave de idempotência
  async pedirEntrega(id: string, corpo: PedidoDeEntregaDaProposta, sessao: Sessao): Promise<void> {
    const proposta = await this.paraEscolher(id, sessao)
    if (motivoSemEntrega(this.dadosDaChegada(proposta))) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_SO_RETIRADA))
    }
    let entrega
    try {
      entrega = await this.entregas.pedir(montarPedido(proposta, id, corpo.cotacao, corpo.telefone))
    } catch (erro) {
      if (erro instanceof CotacaoVencida) {
        throw paraQuemUsa(new ConflictException(MENSAGEM_DE_COTACAO_VENCIDA_NA_PROPOSTA))
      }
      if (erro instanceof EntregasIndisponivel) throw this.cotacaoIndisponivel()
      throw erro
    }
    const { count } = await this.prisma.proposta.updateMany({
      where: { id, situacao: 'aceita', chegada: null },
      data: {
        chegada: 'entrega',
        codigoDaEntrega: entrega.codigo,
        valorDaEntregaEmCentavos: entrega.valorEmCentavos,
        situacaoDaEntrega: entrega.situacao,
        // O teto das próximas cotações (ADR-027) e o que a nova tentativa precisa (SPEC-025)
        referenciaDaEntrega: id,
        valorConfirmadoEmCentavos: entrega.valorEmCentavos,
        telefoneDaEntrega: corpo.telefone,
      },
    })
    if (count === 0) throw this.chegadaEscolhida()
    await this.prisma.valorConfirmado.create({
      data: {
        propostaId: id,
        valorEmCentavos: entrega.valorEmCentavos,
        contaId: sessao.contaId,
        confirmadoEm: new Date(),
      },
    })
    if (entrega.situacao === 'recebido') {
      await this.prisma.situacaoDaEntrega.createMany({
        data: [{ propostaId: id, referencia: id, situacao: 'recebido', em: new Date() }],
        skipDuplicates: true,
      })
    }
    this.registro.registrar({
      acao: 'proposta.entrega_pedida',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
      propostaId: id,
    })
  }

  // A retirada sorteia o código e mostra o endereço, como na SPEC-012 (SPEC-019, CA-9)
  async escolherRetirada(id: string, sessao: Sessao): Promise<void> {
    await this.paraEscolher(id, sessao)
    const { count } = await this.prisma.proposta.updateMany({
      where: { id, situacao: 'aceita', chegada: null },
      data: { chegada: 'retirada', codigoDeRetirada: sortearCodigo() },
    })
    if (count === 0) throw this.chegadaEscolhida()
    this.registro.registrar({
      acao: 'proposta.retirada_escolhida',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
      propostaId: id,
    })
  }

  // Aviso do serviço de entregas (SPEC-019, CA-14). Entregue, a proposta e a oferta ficam
  // concluídas, como na retirada (SPEC-012). Aviso de entrega que a api não conhece é ignorado,
  // para o serviço não repeti-lo para sempre
  async registrarEvento(evento: EventoDaEntrega, agora = new Date()): Promise<void> {
    const { referencia, codigo, situacao } = evento
    const proposta = await this.prisma.proposta.findFirst({
      where: {
        situacao: 'aceita',
        chegada: 'entrega',
        // Só o pedido atual: o aviso atrasado de um pedido anterior não muda nada (SPEC-025, CA-11).
        // A referência em envio é de um pedido que o serviço fez e cuja resposta a api perdeu
        OR: [
          { referenciaDaEntrega: referencia, codigoDaEntrega: codigo },
          { referenciaDaEntrega: null, id: referencia, codigoDaEntrega: codigo },
          { referenciaEmEnvio: referencia },
        ],
      },
      select: {
        id: true,
        ofertaId: true,
        entregueEm: true,
        telefoneDaEntrega: true,
        referenciaEmEnvio: true,
        falhouEm: true,
      },
    })
    if (!proposta) {
      this.logger.warn({ codigo }, 'Aviso de entrega desconhecida')
      return
    }
    const emEnvio = proposta.referenciaEmEnvio === referencia
    // Sem o telefone (entrega de antes da SPEC-025), não há como pedir de novo
    const espera = situacao === 'cancelado' ? 0 : INTERVALO_DA_TENTATIVA_MS
    const proximaTentativaEm = proposta.telefoneDaEntrega
      ? new Date(agora.getTime() + espera)
      : null
    const mudou = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.situacaoDaEntrega.createMany({
        data: [{ propostaId: proposta.id, referencia, situacao, em: new Date(evento.em) }],
        skipDuplicates: true,
      })
      // O mesmo aviso de novo não pode adiar a próxima tentativa (SPEC-025, CA-3)
      if (count === 0) return false
      await tx.proposta.update({
        where: { id: proposta.id },
        data: {
          situacaoDaEntrega: situacao,
          // A do pedido atual: sem ela no aviso, a de um pedido anterior não vale (SPEC-028, CA-21)
          ...(situacao === 'entregador-designado' && {
            coletaPrevistaEm: evento.coletaPrevistaEm ? new Date(evento.coletaPrevistaEm) : null,
          }),
          ...(emEnvio && {
            referenciaDaEntrega: referencia,
            referenciaEmEnvio: null,
            codigoDaEntrega: codigo,
            avisoDoValorEm: null,
            novaCotacaoEmCentavos: null,
            proximaTentativaEm: null,
          }),
          ...(falhou(situacao) && {
            proximaTentativaEm,
            // Só a primeira falha: um novo pedido não reinicia o prazo de espera (SPEC-026, CA-12)
            ...(!proposta.falhouEm && { falhouEm: agora }),
          }),
          ...(situacao === 'entregue' && {
            telefoneDaEntrega: null,
            ...(!proposta.entregueEm && { entregueEm: new Date(evento.em) }),
          }),
        },
      })
      if (situacao === 'entregue') {
        await tx.oferta.updateMany({
          where: { id: proposta.ofertaId, situacao: 'conectada' },
          data: { situacao: 'concluida' },
        })
      }
      return true
    })
    this.logger.log({ acao: 'entrega.situacao', situacao }, 'Situação da entrega')
    // Só o cancelamento: o sem-entregador vem antes de algum entregador ser designado (SPEC-028,
    // CA-16 e CA-17)
    if (mudou && situacao === 'cancelado') await this.doador.coletaQueNaoVem(proposta.id, situacao)
  }

  // A entrega que falhou vira retirada (SPEC-025, CA-14 e CA-15). Tudo na condição da gravação: a
  // rodada pode estar enviando um novo pedido ao mesmo tempo
  async trocarPorRetirada(id: string, sessao: Sessao, agora = new Date()): Promise<void> {
    const daSessao = this.daSessao(id, sessao)
    if (!(await this.prisma.proposta.findFirst({ where: daSessao, select: { id: true } }))) {
      throw this.naoEncontrada()
    }
    const { count } = await this.prisma.proposta.updateMany({
      where: {
        id,
        situacao: 'aceita',
        chegada: 'entrega',
        situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
        referenciaEmEnvio: null,
        oferta: { validade: { gte: inicioDoDia(hojeEmFortaleza(agora)) } },
      },
      data: {
        chegada: 'retirada',
        codigoDeRetirada: sortearCodigo(),
        telefoneDaEntrega: null,
        proximaTentativaEm: null,
        novaCotacaoEmCentavos: null,
      },
    })
    if (count === 0) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_TROCA_INDISPONIVEL))
    }
    this.registro.registrar({
      acao: 'proposta.trocada_por_retirada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
      propostaId: id,
    })
    await this.doador.coletaQueNaoVem(id, 'retirada')
  }

  // O novo valor vira o teto das próximas cotações, e a rodada pede em seguida (SPEC-026, CA-2)
  async confirmarValor(
    id: string,
    valorEmCentavos: number,
    sessao: Sessao,
    agora = new Date(),
  ): Promise<void> {
    await this.exigirAguardandoValor(id, sessao, agora)
    const confirmou = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: {
          AND: [{ id, novaCotacaoEmCentavos: valorEmCentavos }, this.aguardandoValor(agora)],
        },
        data: {
          valorConfirmadoEmCentavos: valorEmCentavos,
          novaCotacaoEmCentavos: null,
          avisoDoValorEm: null,
          proximaTentativaEm: agora,
        },
      })
      if (count === 0) return false
      await tx.valorConfirmado.create({
        data: { propostaId: id, valorEmCentavos, contaId: sessao.contaId, confirmadoEm: agora },
      })
      return true
    })
    if (!confirmou) throw paraQuemUsa(new ConflictException(MENSAGEM_DE_VALOR_MUDADO))
    this.registro.registrar({
      acao: 'proposta.valor_confirmado',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
      propostaId: id,
    })
  }

  // A doação vai para outra instituição, sem reduzir a pontuação desta (SPEC-026, ADR-027)
  async desistir(id: string, sessao: Sessao, agora = new Date()): Promise<void> {
    await this.exigirAguardandoValor(id, sessao, agora)
    const condicao = this.aguardandoValor(agora)
    const devolvida = await this.devolucao.devolver(id, 'desistencia', agora, condicao)
    if (!devolvida) throw paraQuemUsa(new ConflictException(MENSAGEM_SEM_DECISAO_A_TOMAR))
    this.registro.registrar({
      acao: 'proposta.desistencia',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
      propostaId: id,
    })
  }

  private aguardandoValor(agora: Date) {
    return {
      situacao: 'aceita',
      chegada: 'entrega',
      situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
      novaCotacaoEmCentavos: { not: null },
      referenciaEmEnvio: null,
      oferta: { validade: { gte: inicioDoDia(hojeEmFortaleza(agora)) } },
    } satisfies Prisma.PropostaWhereInput
  }

  private async exigirAguardandoValor(id: string, sessao: Sessao, agora: Date): Promise<void> {
    const daSessao = this.daSessao(id, sessao)
    const buscar = (where: Prisma.PropostaWhereInput) =>
      this.prisma.proposta.findFirst({ where, select: { id: true } })
    if (!(await buscar(daSessao))) throw this.naoEncontrada()
    if (!(await buscar({ AND: [daSessao, this.aguardandoValor(agora)] }))) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_SEM_DECISAO_A_TOMAR))
    }
  }

  // A proposta da instituição, aceita e sem forma escolhida (SPEC-019, CA-10 e CA-17)
  private async paraEscolher(id: string, sessao: Sessao) {
    const proposta = await this.prisma.proposta.findFirst({
      where: this.daSessao(id, sessao),
      select: SELECAO_DA_CHEGADA,
    })
    if (!proposta) throw this.naoEncontrada()
    if (proposta.situacao !== 'aceita') {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_PROPOSTA_NAO_ACEITA))
    }
    if (proposta.chegada) throw this.chegadaEscolhida()
    return proposta
  }

  private dadosDaChegada(proposta: Awaited<ReturnType<PropostasService['paraEscolher']>>) {
    return {
      modo: proposta.oferta.modo,
      telefoneParaColeta: proposta.oferta.telefoneParaColeta,
      itens: proposta.oferta.itens,
      cepDoDoador: proposta.oferta.doador.cep,
      cepDaInstituicao: proposta.necessidade.instituicao.cep,
    }
  }

  private chegadaEscolhida() {
    return paraQuemUsa(new ConflictException(MENSAGEM_DE_CHEGADA_ESCOLHIDA))
  }

  private cotacaoIndisponivel() {
    return paraQuemUsa(new ServiceUnavailableException(MENSAGEM_DE_COTACAO_INDISPONIVEL))
  }

  // A oferta volta a concorrer; quem recusou não a recebe de novo, como no prazo vencido (CA-12)
  async recusar(id: string, sessao: Sessao, agora = new Date()): Promise<void> {
    const proposta = await this.prisma.proposta.findFirst({
      where: this.daSessao(id, sessao),
      select: { situacao: true, prazo: true, ofertaId: true, necessidadeId: true },
    })
    if (!proposta) throw this.naoEncontrada()
    if (proposta.situacao !== 'pendente' || proposta.prazo <= agora) throw this.respondida()

    await this.responder(async (tx) => {
      const { count } = await tx.proposta.updateMany({
        where: { id, situacao: 'pendente', prazo: { gt: agora } },
        data: { situacao: 'recusada', respondidaEm: agora },
      })
      if (count === 0) throw new JaRespondida()
      await tx.necessidade.updateMany({
        where: { id: proposta.necessidadeId, situacao: 'em_andamento' },
        data: { situacao: 'aberta' },
      })
      await tx.oferta.updateMany({
        where: { id: proposta.ofertaId, situacao: 'em_proposta' },
        data: { situacao: 'disponivel' },
      })
    })
    contar('propostas_respondidas', { situacao: 'recusada' })
    this.registro.registrar({
      acao: 'proposta.recusada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  private async responder(gravar: (tx: Prisma.TransactionClient) => Promise<void>): Promise<void> {
    try {
      await this.prisma.$transaction(gravar)
    } catch (erro) {
      if (erro instanceof JaRespondida) throw this.respondida()
      throw erro
    }
  }

  // A de outra instituição responde igual à que não existe (CA-16)
  private daSessao(id: string, sessao: Sessao) {
    if (!FORMATO_DE_UUID.test(id)) throw this.naoEncontrada()
    return { id, necessidade: { instituicao: { contaId: sessao.contaId } } }
  }

  private naoEncontrada() {
    return paraQuemUsa(new NotFoundException(MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA))
  }

  private respondida() {
    return paraQuemUsa(new ConflictException(MENSAGEM_DE_PROPOSTA_RESPONDIDA))
  }
}
