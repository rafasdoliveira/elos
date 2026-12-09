import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  MENSAGEM_DE_CONTATO_BLOQUEADO,
  MENSAGEM_DE_OFERTA_NAO_ENCONTRADA,
  MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA,
  MENSAGEM_DE_RETIRADA_CONCLUIDA,
  MENSAGEM_DO_TEXTO,
  MENSAGEM_SEM_RETIRADA_A_COMBINAR,
  temContato,
  textoDaMensagem,
  type MensagemDaConversa,
} from '@elos/contratos'

import { FORMATO_DE_UUID } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

// Por onde cada lado chega à conversa: a instituição pela proposta, o doador pela oferta (ADR-008)
export type Lado =
  { autor: 'instituicao'; propostaId: string } | { autor: 'doador'; ofertaId: string }

type Proposta = { id: string; situacao: string; retiradaEm: Date | null }

// A conversa da retirada vale entre o aceite e a retirada (SPEC-013, CA-12 e CA-13)
@Injectable()
export class MensagensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  async listar(lado: Lado, sessao: Sessao): Promise<MensagemDaConversa[]> {
    const propostaId = await this.conversa(lado, sessao)
    const mensagens = await this.prisma.mensagem.findMany({
      where: { propostaId },
      orderBy: { enviadaEm: 'asc' },
      select: { id: true, autor: true, texto: true, enviadaEm: true },
    })
    return mensagens.map(({ enviadaEm, ...mensagem }) => ({
      ...mensagem,
      enviadaEm: enviadaEm.toISOString(),
    }))
  }

  // O texto nunca vai ao log, nem o bloqueado (CA-16)
  async enviar(lado: Lado, texto: unknown, sessao: Sessao): Promise<MensagemDaConversa> {
    const propostaId = await this.conversa(lado, sessao)
    const lido = textoDaMensagem.safeParse(texto)
    if (!lido.success) throw paraQuemUsa(new BadRequestException(MENSAGEM_DO_TEXTO))
    const acao = { contaId: sessao.contaId, perfil: sessao.perfil, propostaId }
    if (temContato(lido.data)) {
      this.registro.registrar({ acao: 'mensagem.bloqueada', ...acao })
      throw paraQuemUsa(new UnprocessableEntityException(MENSAGEM_DE_CONTATO_BLOQUEADO))
    }
    const { enviadaEm, ...mensagem } = await this.prisma.mensagem.create({
      data: { propostaId, autor: lado.autor, texto: lido.data },
      select: { id: true, autor: true, texto: true, enviadaEm: true },
    })
    this.registro.registrar({ acao: 'mensagem.enviada', ...acao })
    return { ...mensagem, enviadaEm: enviadaEm.toISOString() }
  }

  // Devolve o id da proposta aceita; de outra conta, 404 sem dizer se existe (CA-14)
  private async conversa(lado: Lado, sessao: Sessao): Promise<string> {
    if (lado.autor === 'instituicao') {
      const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA))
      if (!FORMATO_DE_UUID.test(lado.propostaId)) throw naoEncontrada
      const proposta = await this.prisma.proposta.findFirst({
        where: {
          id: lado.propostaId,
          necessidade: { instituicao: { contaId: sessao.contaId } },
        },
        select: { id: true, situacao: true, retiradaEm: true },
      })
      if (!proposta) throw naoEncontrada
      return this.aberta(proposta)
    }

    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_OFERTA_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(lado.ofertaId)) throw naoEncontrada
    const oferta = await this.prisma.oferta.findFirst({
      where: { id: lado.ofertaId, doador: { contaId: sessao.contaId } },
      select: {
        propostas: {
          where: { situacao: 'aceita' },
          select: { id: true, situacao: true, retiradaEm: true },
        },
      },
    })
    if (!oferta) throw naoEncontrada
    const [proposta] = oferta.propostas
    if (!proposta) throw paraQuemUsa(new ConflictException(MENSAGEM_SEM_RETIRADA_A_COMBINAR))
    return this.aberta(proposta)
  }

  private aberta(proposta: Proposta): string {
    if (proposta.retiradaEm) {
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_RETIRADA_CONCLUIDA))
    }
    if (proposta.situacao !== 'aceita') {
      throw paraQuemUsa(new ConflictException(MENSAGEM_SEM_RETIRADA_A_COMBINAR))
    }
    return proposta.id
  }
}
