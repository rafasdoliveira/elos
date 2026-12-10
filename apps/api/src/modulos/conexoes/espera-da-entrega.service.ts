import { Injectable } from '@nestjs/common'
import { hojeEmFortaleza } from '@elos/contratos'

import { inicioDoDia } from '../../compartilhado/formatos.js'
import { RegistroDeAcoes } from '../../compartilhado/logs/registro-de-acoes.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'
import { PontuacaoService } from '../pontuacao/pontuacao.service.js'
import { AvisosDaEntregaService } from './avisos-da-entrega.service.js'
import { DevolucaoService } from './devolucao.service.js'
import { SITUACOES_DE_FALHA } from './entrega.js'
import { prazoParaResponder } from './pontuacao.js'

const EM_FALHA = {
  situacao: 'aceita' as const,
  chegada: 'entrega' as const,
  situacaoDaEntrega: { in: SITUACOES_DE_FALHA },
}

// O prazo de espera da entrega que falha (SPEC-026, ADR-018)
@Injectable()
export class EsperaDaEntregaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registro: RegistroDeAcoes,
    private readonly pontuacao: PontuacaoService,
    private readonly devolucao: DevolucaoService,
    private readonly avisos: AvisosDaEntregaService,
  ) {}

  async rodada(agora: Date): Promise<void> {
    await this.iniciar(agora)
    await this.encerrar(agora)
  }

  // Da primeira falha; a que já estava em falha antes da SPEC-026 conta de agora (CA-18)
  private async iniciar(agora: Date): Promise<void> {
    const semPrazo = await this.prisma.proposta.findMany({
      where: { ...EM_FALHA, esperaAte: null },
      select: { id: true, falhouEm: true, oferta: { select: { validade: true } } },
    })
    if (semPrazo.length === 0) return
    const { versao: _versao, ...valores } = await this.pontuacao.atual()
    for (const { id, falhouEm, oferta } of semPrazo) {
      const inicio = falhouEm ?? agora
      const validade = oferta.validade.toISOString().slice(0, 10)
      const prazo = prazoParaResponder(validade, hojeEmFortaleza(inicio), valores)
      await this.prisma.proposta.updateMany({
        where: { id, esperaAte: null },
        data: { esperaAte: new Date(inicio.getTime() + prazo) },
      })
    }
  }

  private async encerrar(agora: Date): Promise<void> {
    const hoje = inicioDoDia(hojeEmFortaleza(agora))
    // Com um pedido enviado e sem resposta, espera saber se ele existe (CA-16)
    const noPrazoVencido = { esperaAte: { lte: agora }, referenciaEmEnvio: null }
    const propostas = await this.prisma.proposta.findMany({
      where: { ...EM_FALHA, OR: [{ oferta: { validade: { lt: hoje } } }, noPrazoVencido] },
      select: { id: true, oferta: { select: { validade: true } } },
    })
    for (const { id, oferta } of propostas) {
      const motivo = oferta.validade < hoje ? 'validade' : 'prazo'
      const condicao = motivo === 'validade' ? {} : noPrazoVencido
      const devolvida = await this.devolucao.devolver(id, motivo, agora, condicao)
      if (!devolvida) continue
      // Sem ids: eles ligariam o doador à instituição (SPEC-010, CA-17)
      this.registro.registrarSemConta('proposta.devolvida')
      await this.avisos.devolvida(devolvida, motivo)
    }
  }
}
