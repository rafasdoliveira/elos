import { Injectable } from '@nestjs/common'
import type { Perfil } from '@elos/contratos'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

export interface AcaoDeNegocio {
  // No formato <assunto>.<fato>, no passado: "oferta.criada", "cadastro.aprovado"
  acao: string
  // Id opaco da conta: nunca nome, e-mail ou CNPJ (ADR-014)
  contaId: string
  perfil: Perfil
  // Id opaco da proposta, quando a ação é sobre uma conversa (SPEC-013, CA-16)
  propostaId?: string
}

// O traceId não é passado: o logger da requisição já o leva em toda linha (nestjs-pino)
@Injectable()
export class RegistroDeAcoes {
  constructor(@InjectPinoLogger('acoes') private readonly logger: PinoLogger) {}

  registrar({ acao, contaId, perfil, propostaId }: AcaoDeNegocio): void {
    this.logger.info({ acao, contaId, perfil, ...(propostaId && { propostaId }) }, acao)
  }

  // Para a ação sem conta conhecida, como entrar com um e-mail sem cadastro: o e-mail não vai ao log
  registrarSemConta(acao: string): void {
    this.logger.info({ acao }, acao)
  }
}
