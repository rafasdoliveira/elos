import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  MENSAGEM_DE_DENUNCIA_ENCERRADA,
  MENSAGEM_DE_DENUNCIA_NAO_ENCONTRADA,
  type AutorDaMensagem,
  type DenunciaNaLista,
  type DetalheDaDenuncia,
  type EncerramentoDaDenuncia,
  type MotivoDaDenuncia,
  type ResultadoDaDenuncia,
  type SituacaoDaDenuncia,
} from '@elos/contratos'

import { FORMATO_DE_UUID } from '../../compartilhado/formatos.js'
import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

const TAMANHO_DO_TRECHO = 120

const DA_LISTA = {
  id: true,
  criadaEm: true,
  motivo: true,
  comentario: true,
  resultado: true,
  observacao: true,
  encerradaEm: true,
  encerradaPor: { select: { email: true } },
  mensagem: { select: { id: true, autor: true, texto: true, propostaId: true } },
} as const

interface DenunciaGravada {
  id: string
  criadaEm: Date
  motivo: MotivoDaDenuncia
  comentario: string | null
  resultado: ResultadoDaDenuncia | null
  observacao: string | null
  encerradaEm: Date | null
  encerradaPor: { email: string } | null
  mensagem: { id: string; autor: AutorDaMensagem; texto: string; propostaId: string }
}

function trecho(texto: string): string {
  return texto.length > TAMANHO_DO_TRECHO ? `${texto.slice(0, TAMANHO_DO_TRECHO)}…` : texto
}

// Só quem recebeu a mensagem a denuncia: o denunciante é o outro lado (SPEC-022)
function outroLado(autor: AutorDaMensagem): AutorDaMensagem {
  return autor === 'doador' ? 'instituicao' : 'doador'
}

function naLista(denuncia: DenunciaGravada): DenunciaNaLista {
  const { resultado, observacao, encerradaEm, encerradaPor } = denuncia
  return {
    id: denuncia.id,
    criadaEm: denuncia.criadaEm.toISOString(),
    motivo: denuncia.motivo,
    denunciante: outroLado(denuncia.mensagem.autor),
    trecho: trecho(denuncia.mensagem.texto),
    // O id da proposta já é opaco (ADR-008); o código curto só ajuda o admin a se referir a ela
    conexao: denuncia.mensagem.propostaId.slice(0, 8).toUpperCase(),
    encerramento:
      resultado && observacao !== null && encerradaEm && encerradaPor
        ? { resultado, observacao, email: encerradaPor.email, em: encerradaEm.toISOString() }
        : null,
  }
}

// A análise das denúncias pelo admin (SPEC-022): a conversa aparece só com "Doador" e
// "Instituição", sem dado das contas (ADR-008, CA-8)
@Injectable()
export class DenunciasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  // As abertas da mais antiga à mais recente (CA-6); as encerradas, da última encerrada
  async listar(situacao: SituacaoDaDenuncia): Promise<DenunciaNaLista[]> {
    const denuncias = await this.prisma.denuncia.findMany({
      where: { resultado: situacao === 'aberta' ? null : { not: null } },
      orderBy: situacao === 'aberta' ? { criadaEm: 'asc' } : { encerradaEm: 'desc' },
      select: DA_LISTA,
    })
    return denuncias.map(naLista)
  }

  async detalhe(id: string): Promise<DetalheDaDenuncia> {
    const denuncia = await this.buscar(id)
    const conversa = await this.prisma.mensagem.findMany({
      where: { propostaId: denuncia.mensagem.propostaId },
      orderBy: { enviadaEm: 'asc' },
      select: {
        id: true,
        autor: true,
        texto: true,
        enviadaEm: true,
        denuncia: { select: { resultado: true } },
      },
    })
    return {
      ...naLista(denuncia),
      comentario: denuncia.comentario,
      mensagemId: denuncia.mensagem.id,
      conversa: conversa.map((mensagem) => ({
        id: mensagem.id,
        autor: mensagem.autor,
        texto: mensagem.texto,
        enviadaEm: mensagem.enviadaEm.toISOString(),
        // Só a desta denúncia: os dois lados podem ter denunciado na mesma conversa
        denunciada: mensagem.id === denuncia.mensagem.id,
        removida: mensagem.denuncia?.resultado === 'procedente',
      })),
    }
  }

  // Só a aberta muda: o segundo admin a encerrar recebe 409 (CA-13). A observação não vai ao log
  // (CA-14)
  async encerrar(id: string, dados: EncerramentoDaDenuncia, sessao: Sessao): Promise<void> {
    const encerrada = FORMATO_DE_UUID.test(id)
      ? await this.prisma.denuncia.updateMany({
          where: { id, resultado: null },
          data: { ...dados, encerradaPorId: sessao.contaId, encerradaEm: new Date() },
        })
      : { count: 0 }
    if (encerrada.count === 0) {
      await this.buscar(id)
      throw paraQuemUsa(new ConflictException(MENSAGEM_DE_DENUNCIA_ENCERRADA))
    }
    this.registro.registrar({
      acao: 'denuncia.encerrada',
      contaId: sessao.contaId,
      perfil: sessao.perfil,
    })
  }

  private async buscar(id: string): Promise<DenunciaGravada> {
    const naoEncontrada = paraQuemUsa(new NotFoundException(MENSAGEM_DE_DENUNCIA_NAO_ENCONTRADA))
    if (!FORMATO_DE_UUID.test(id)) throw naoEncontrada
    const denuncia = await this.prisma.denuncia.findUnique({ where: { id }, select: DA_LISTA })
    if (!denuncia) throw naoEncontrada
    return denuncia
  }
}
