import { Injectable } from '@nestjs/common'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

export type Perfil = 'admin' | 'instituicao' | 'empresa'

export interface AcaoDeNegocio {
  // No formato <assunto>.<fato>, no passado: "oferta.criada", "cadastro.aprovado"
  acao: string
  // Id opaco da conta: nunca nome, e-mail ou CNPJ (ADR-014)
  contaId: string
  perfil: Perfil
}

// O traceId não é passado: o logger da requisição já o leva em toda linha (nestjs-pino)
@Injectable()
export class RegistroDeAcoes {
  constructor(@InjectPinoLogger('acoes') private readonly logger: PinoLogger) {}

  registrar({ acao, contaId, perfil }: AcaoDeNegocio): void {
    this.logger.info({ acao, contaId, perfil }, acao)
  }
}
