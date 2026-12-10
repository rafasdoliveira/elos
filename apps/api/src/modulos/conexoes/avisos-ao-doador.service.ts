import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  ASSUNTO_DA_COLETA_QUE_NAO_VEM,
  FRASES_DA_COLETA_QUE_NAO_VEM,
  type FimDaEntrega,
} from '@elos/contratos'

import { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { PrismaService } from '../../compartilhado/prisma/prisma.service.js'

// O que fez o entregador não vir mais: o cancelamento dele, a troca pela retirada ou a devolução
export type ColetaQueNaoVem = 'cancelado' | FimDaEntrega

function motivoDoLog(fim: ColetaQueNaoVem): 'cancelado' | 'retirada' | 'devolvida' {
  return fim === 'cancelado' || fim === 'retirada' ? fim : 'devolvida'
}

function frase(fim: ColetaQueNaoVem): string {
  if (fim === 'cancelado' || fim === 'retirada' || fim === 'validade') {
    return FRASES_DA_COLETA_QUE_NAO_VEM[fim]
  }
  return FRASES_DA_COLETA_QUE_NAO_VEM.devolvida
}

// Avisa o doador de que não precisa mais esperar o entregador (SPEC-028, CA-16). Nada da
// instituição (ADR-008); a falha no envio não desfaz a mudança (ADR-015, CA-18)
@Injectable()
export class AvisosAoDoadorService {
  private readonly logger = new Logger(AvisosAoDoadorService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EnvioDeEmail,
    private readonly config: ConfigService,
  ) {}

  // Nunca falha: quem chama já gravou a mudança, e o que vem depois dela (o aviso à instituição, o
  // log) não pode ser pulado por um e-mail que não saiu (CA-18)
  async coletaQueNaoVem(propostaId: string, fim: ColetaQueNaoVem): Promise<void> {
    try {
      await this.enviar(propostaId, fim)
    } catch {
      this.logger.error({ acao: 'email.coleta.falhou' }, 'email.coleta.falhou')
    }
  }

  private async enviar(propostaId: string, fim: ColetaQueNaoVem): Promise<void> {
    const proposta = await this.prisma.proposta.findUnique({
      where: { id: propostaId },
      select: {
        codigoDaEntrega: true,
        oferta: {
          select: {
            id: true,
            produto: true,
            doador: { select: { contaId: true, conta: { select: { email: true } } } },
          },
        },
      },
    })
    if (!proposta?.codigoDaEntrega) return
    const { oferta } = proposta
    const { contaId } = oferta.doador
    // || e não ??: WEB_URL vazio no ambiente também usa o padrão, como no ConexoesService
    const web = this.config.get<string>('WEB_URL') || 'http://localhost:5173'
    const texto = [
      frase(fim),
      '',
      `Produto: ${oferta.produto}`,
      `Entrega: ${proposta.codigoDaEntrega}`,
      '',
      `Ver a entrega: ${web}/doador/ofertas/${oferta.id}/entrega`,
    ].join('\n')
    try {
      await this.email.enviar({
        para: oferta.doador.conta.email,
        assunto: ASSUNTO_DA_COLETA_QUE_NAO_VEM,
        texto,
      })
    } catch {
      this.logger.error({ acao: 'email.coleta.falhou', contaId }, 'email.coleta.falhou')
      return
    }
    // Sem produto, código nem endereço (ADR-014, CA-23)
    const motivo = motivoDoLog(fim)
    this.logger.log({ acao: 'email.coleta.enviado', contaId, motivo }, 'email.coleta.enviado')
  }
}
