import { ConflictException, Injectable } from '@nestjs/common'
import {
  MENSAGEM_DE_PONTUACAO_DESATUALIZADA,
  VALORES_INICIAIS_DA_PONTUACAO,
  campoDaPontuacao,
  type CampoDaPontuacao,
  type ConfiguracaoDaPontuacao,
  type EdicaoDaPontuacao,
  type MudancaDaPontuacao,
  type ValoresDaPontuacao,
} from '@elos/contratos'

import { paraQuemUsa } from '../../compartilhado/logs/filtro-de-excecoes.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { travar } from '../../compartilhado/prisma/travas.js'
import type { Sessao } from '../../compartilhado/sessao/guarda-de-sessao.js'

// Um salvamento por vez: dois admins com a mesma versão não gravam os dois (CA-7)
const TRAVA_DA_PONTUACAO = 'pontuacao:configuracao'
const MAIS_RECENTE = [{ criadaEm: 'desc' as const }, { id: 'desc' as const }]

interface Versao {
  id: string
  pesoPrioridade: number
  pesoUrgencia: number
  pesoProximidade: number
  pesoEquidade: number
  prazoPereciveisHoras: number
  prazoDemaisHoras: number
  digitosDoCep: number
}

function valoresDa(versao: Versao): ValoresDaPontuacao {
  return {
    pesos: {
      prioridade: versao.pesoPrioridade,
      urgencia: versao.pesoUrgencia,
      proximidade: versao.pesoProximidade,
      equidade: versao.pesoEquidade,
    },
    prazoPereciveisHoras: versao.prazoPereciveisHoras,
    prazoDemaisHoras: versao.prazoDemaisHoras,
    digitosDoCep: versao.digitosDoCep,
  }
}

function porCampo(valores: ValoresDaPontuacao): Record<CampoDaPontuacao, number> {
  return {
    ...valores.pesos,
    prazoPereciveisHoras: valores.prazoPereciveisHoras,
    prazoDemaisHoras: valores.prazoDemaisHoras,
    digitosDoCep: valores.digitosDoCep,
  }
}

function diferencas(de: ValoresDaPontuacao, para: ValoresDaPontuacao) {
  const antes = porCampo(de)
  const depois = porCampo(para)
  return campoDaPontuacao.options
    .filter((campo) => antes[campo] !== depois[campo])
    .map((campo) => ({ campo, de: antes[campo], para: depois[campo] }))
}

// A configuração da conexão (SPEC-021): cada salvamento é uma versão nova, e a atual é a mais
// recente. A rodada da conexão lê daqui os pesos, os prazos e os dígitos do CEP (ADR-019)
@Injectable()
export class PontuacaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
  ) {}

  async atual(): Promise<ConfiguracaoDaPontuacao> {
    const versao = await this.prisma.configuracaoDaPontuacao.findFirst({ orderBy: MAIS_RECENTE })
    return versao
      ? { ...valoresDa(versao), versao: versao.id }
      : { ...VALORES_INICIAIS_DA_PONTUACAO, versao: null }
  }

  async salvar(
    { versao, ...valores }: EdicaoDaPontuacao,
    sessao: Sessao,
  ): Promise<ConfiguracaoDaPontuacao> {
    const salva = await this.prisma.$transaction(async (tx) => {
      await travar(tx, TRAVA_DA_PONTUACAO)
      const atual = await tx.configuracaoDaPontuacao.findFirst({ orderBy: MAIS_RECENTE })
      if ((atual?.id ?? null) !== versao) {
        throw paraQuemUsa(new ConflictException(MENSAGEM_DE_PONTUACAO_DESATUALIZADA))
      }
      const antes = atual ? valoresDa(atual) : VALORES_INICIAIS_DA_PONTUACAO
      // Nada mudou: sem versão nova, para o histórico não ganhar uma linha vazia
      if (diferencas(antes, valores).length === 0) return null
      return tx.configuracaoDaPontuacao.create({
        data: {
          pesoPrioridade: valores.pesos.prioridade,
          pesoUrgencia: valores.pesos.urgencia,
          pesoProximidade: valores.pesos.proximidade,
          pesoEquidade: valores.pesos.equidade,
          prazoPereciveisHoras: valores.prazoPereciveisHoras,
          prazoDemaisHoras: valores.prazoDemaisHoras,
          digitosDoCep: valores.digitosDoCep,
          alteradaPorId: sessao.contaId,
        },
      })
    })
    if (!salva) return { ...valores, versao }
    // Sem os valores: o histórico já os guarda, e o log fica só com quem agiu (ADR-014)
    this.registro.registrar({ acao: 'pontuacao.alterada', ...sessao })
    return { ...valoresDa(salva), versao: salva.id }
  }

  // Cada versão comparada com a anterior; a primeira, com os valores iniciais (CA-11)
  async historico(): Promise<MudancaDaPontuacao[]> {
    const versoes = await this.prisma.configuracaoDaPontuacao.findMany({
      orderBy: [{ criadaEm: 'asc' }, { id: 'asc' }],
      include: { alteradaPor: { select: { email: true } } },
    })
    let anterior: ValoresDaPontuacao = VALORES_INICIAIS_DA_PONTUACAO
    const mudancas = versoes.map((versao) => {
      const valores = valoresDa(versao)
      const mudanca = {
        id: versao.id,
        em: versao.criadaEm.toISOString(),
        email: versao.alteradaPor.email,
        campos: diferencas(anterior, valores),
      }
      anterior = valores
      return mudanca
    })
    return mudancas.reverse()
  }
}
