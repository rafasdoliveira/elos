import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { EnvioDeEmail } from '../../compartilhado/email/envio-de-email.js'
import { dataEHora } from './conexoes.service.js'

export interface Destino {
  propostaId: string
  contaId: string
  email: string
  produto: string
}

function emReais(centavos: number): string {
  return `R$ ${(centavos / 100).toFixed(2).replace('.', ',')}`
}

const DEVOLUCAO = {
  prazo: {
    assunto: 'A doação passou para outra instituição',
    texto:
      'A entrega não saiu a tempo, e a doação passou para outra instituição. Isso não reduz a sua pontuação.',
  },
  validade: {
    assunto: 'A validade da doação terminou',
    texto: 'A validade da doação terminou antes da entrega. Isso não reduz a sua pontuação.',
  },
}

// Os e-mails do fim da entrega que falha (SPEC-026), sem nada do doador (ADR-008). A falha no envio
// não desfaz a mudança (ADR-015)
@Injectable()
export class AvisosDaEntregaService {
  private readonly logger = new Logger(AvisosDaEntregaService.name)

  constructor(
    private readonly email: EnvioDeEmail,
    private readonly config: ConfigService,
  ) {}

  async novoValor(
    destino: Destino,
    valores: { novo: number; confirmado: number; esperaAte: Date },
  ): Promise<void> {
    await this.enviar(destino, 'email.valor.falhou', 'A entrega da sua doação ficou mais cara', [
      'A nova cotação da entrega passou do valor que você confirmou.',
      '',
      `Produto: ${destino.produto}`,
      `Valor confirmado: ${emReais(valores.confirmado)}`,
      `Novo valor: ${emReais(valores.novo)}`,
      '',
      `Decida até ${dataEHora(valores.esperaAte)}. Depois disso, a doação passa para outra instituição.`,
    ])
  }

  async devolvida(destino: Destino, motivo: 'prazo' | 'validade'): Promise<void> {
    const { assunto, texto } = DEVOLUCAO[motivo]
    await this.enviar(destino, 'email.devolucao.falhou', assunto, [
      texto,
      '',
      `Produto: ${destino.produto}`,
    ])
  }

  private async enviar(
    { contaId, email, propostaId }: Destino,
    acaoDaFalha: string,
    assunto: string,
    linhas: string[],
  ): Promise<void> {
    // || e não ??: WEB_URL vazio no ambiente também usa o padrão, como no ConexoesService
    const web = this.config.get<string>('WEB_URL') || 'http://localhost:5173'
    const link = `Ver a proposta: ${web}/instituicao/propostas/${propostaId}`
    try {
      await this.email.enviar({ para: email, assunto, texto: [...linhas, '', link].join('\n') })
    } catch {
      this.logger.error({ acao: acaoDaFalha, contaId }, acaoDaFalha)
    }
  }
}
